// Sao lưu và diễn tập khôi phục. Kết nối lấy từ PGHOST, PGPORT, PGDATABASE, PGUSER và PGPASSWORD hoặc PGPASSFILE.
// Trên máy phát triển, dùng `node scripts/jinflow.mjs backup` và `restore-check`.
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
    closeSync,
    createReadStream,
    existsSync,
    mkdirSync,
    mkdtempSync,
    openSync,
    readFileSync,
    readdirSync,
    renameSync,
    rmSync,
    statSync,
    writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { basename, isAbsolute, join, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const KEEP = 14;
const BACKUP_NAME = /^jinflow-\d{8}T\d{6}Z\.dump$/;
const root = fileURLToPath(new URL("../", import.meta.url));

function directory() {
    const value = process.env.JINFLOW_BACKUP_DIR;
    if (!value || !isAbsolute(value))
        throw new Error("Đặt JINFLOW_BACKUP_DIR thành đường dẫn tuyệt đối.");
    if ((resolve(value) + sep).startsWith(resolve(root) + sep))
        throw new Error("JINFLOW_BACKUP_DIR phải nằm ngoài repository.");
    mkdirSync(value, { recursive: true });
    return value;
}

function tool(name) {
    const bin = process.env.JINFLOW_PG_BIN;
    const file = process.platform === "win32" ? `${name}.exe` : name;
    return bin ? join(bin, file) : file;
}

function execute(name, args, { env = process.env, input, output } = {}) {
    // pg_ctl leaves a server behind. A pipe would stay open as long as that server runs.
    const detached = name === "pg_ctl";
    return spawnSync(tool(name), args, {
        env,
        input,
        encoding: "utf8",
        windowsHide: true,
        stdio: detached ? "ignore" : ["pipe", output ?? "pipe", "pipe"],
    });
}

function run(name, args, options) {
    const result = execute(name, args, options);
    if (result.status !== 0)
        throw new Error(
            `${name} không chạy thành công (${result.error?.code ?? result.status}). ${(result.stderr ?? "").trim().slice(0, 600)}`,
        );
    return result.stdout ?? "";
}

async function sha256(file) {
    const hash = createHash("sha256");
    await pipeline(createReadStream(file), hash);
    return hash.digest("hex");
}

function backups(folder) {
    return readdirSync(folder)
        .filter((name) => BACKUP_NAME.test(name))
        .sort();
}

const seconds = (since) => `${((Date.now() - since) / 1000).toFixed(1)} giây`;

async function backup() {
    const folder = directory();
    const started = Date.now();
    const stamp = new Date()
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d+/, "");
    const file = join(folder, `jinflow-${stamp}.dump`);
    const partial = `${file}.partial`;
    try {
        run("pg_dump", [
            "--format=custom",
            "--no-password",
            `--file=${partial}`,
        ]);
        if (
            !run("pg_restore", ["--list", partial]).includes(
                "flyway_schema_history",
            )
        )
            throw new Error("Bản sao lưu không chứa dữ liệu JinFlow.");
        writeFileSync(
            `${file}.sha256`,
            `${await sha256(partial)}  ${basename(file)}\n`,
        );
        renameSync(partial, file);
    } catch (error) {
        rmSync(partial, { force: true });
        throw error;
    }
    // Chỉ dọn sau khi bản mới đã hoàn tất, và chỉ những file do lệnh này tạo.
    const surplus = backups(folder).slice(0, -KEEP);
    for (const name of surplus) {
        rmSync(join(folder, name));
        rmSync(join(folder, `${name}.sha256`), { force: true });
    }
    console.log(
        `Đã sao lưu ${file} (${Math.ceil(statSync(file).size / 1024)} KB, ${seconds(started)}). Giữ ${backups(folder).length} bản, đã xóa ${surplus.length} bản cũ.`,
    );
}

function freePort() {
    return new Promise((done, reject) => {
        const probe = createServer();
        probe.once("error", reject);
        probe.listen(0, "127.0.0.1", () => {
            const { port } = probe.address();
            probe.close(() => done(port));
        });
    });
}

/** Dựng máy chủ tạm giống production, khôi phục, nâng cấp, khởi động rồi xóa. Không chạm database đang dùng. */
async function restoreCheck(requested) {
    const folder = directory();
    const newest = backups(folder).at(-1);
    const file = requested
        ? resolve(requested)
        : newest && join(folder, newest);
    if (!file || !existsSync(file))
        throw new Error("Không tìm thấy bản sao lưu.");
    const jar = resolve(
        process.env.JINFLOW_BACKEND_JAR ??
            join(
                root,
                "apps/backend/target/jinflow-backend-0.1.0-SNAPSHOT.jar",
            ),
    );
    if (!existsSync(jar)) throw new Error("Thiếu file JAR. Chạy build trước.");
    const checksum = `${file}.sha256`;
    if (existsSync(checksum)) {
        if (
            readFileSync(checksum, "utf8").split(/\s/)[0] !==
            (await sha256(file))
        )
            throw new Error(
                "Bản sao lưu đã bị thay đổi, mã kiểm tra không khớp.",
            );
    } else console.log("Bản này không có mã kiểm tra đi kèm.");

    // Dữ liệu thật được bung ra ở đây, nên thư mục tạm nằm cạnh các bản sao lưu và bị xóa khi xong.
    const work = mkdtempSync(join(folder, "restore-check-"));
    const data = join(work, "pg");
    const passwords = Object.fromEntries(
        ["jinflow_drill_admin", "jinflow_owner", "jinflow_runtime"].map(
            (role) => [role, randomBytes(24).toString("hex")],
        ),
    );
    const clean = Object.fromEntries(
        Object.entries(process.env).filter(
            ([key]) => !/^PG|PASSWORD|^JINFLOW_DB_/i.test(key),
        ),
    );
    const pgPort = await freePort();
    const as = (role, database = "jinflow") => ({
        env: {
            ...clean,
            PGHOST: "127.0.0.1",
            PGPORT: String(pgPort),
            PGDATABASE: database,
            PGUSER: role,
            PGPASSWORD: passwords[role],
        },
    });
    const sql = ["-X", "-q", "-v", "ON_ERROR_STOP=1"];
    const java = clean.JAVA_HOME
        ? join(clean.JAVA_HOME, "bin", "java")
        : "java";
    const application = (role, port) => ({
        ...clean,
        JINFLOW_DB_URL: `jdbc:postgresql://127.0.0.1:${pgPort}/jinflow`,
        JINFLOW_DB_USER: role,
        JINFLOW_DB_PASSWORD: passwords[role],
        JINFLOW_DB_RUNTIME_USER: "jinflow_runtime",
        JINFLOW_HTTP_PORT: String(port),
    });
    const log = openSync(join(work, "app.log"), "a");
    const total = Date.now();
    let started = false;
    let server;
    try {
        const passwordFile = join(work, "pw");
        writeFileSync(passwordFile, passwords.jinflow_drill_admin);
        run("initdb", [
            "-D",
            data,
            "-U",
            "jinflow_drill_admin",
            "-A",
            "scram-sha-256",
            `--pwfile=${passwordFile}`,
            "--encoding=UTF8",
            "--locale=C",
        ]);
        rmSync(passwordFile);
        started = true;
        run("pg_ctl", [
            "start",
            "-D",
            data,
            "-l",
            join(work, "pg.log"),
            "-o",
            `-h 127.0.0.1 -p ${pgPort}`,
            "-w",
        ]);
        const admin = as("jinflow_drill_admin", "postgres");
        run(
            "psql",
            [
                ...sql,
                "-f",
                join(
                    root,
                    "infrastructure/postgresql/provision-production.psql",
                ),
            ],
            admin,
        );
        run("psql", sql, {
            ...admin,
            input: ["jinflow_owner", "jinflow_runtime"]
                .map(
                    (role) =>
                        `alter role ${role} password '${passwords[role]}';`,
                )
                .join("\n"),
        });

        let step = Date.now();
        run(
            "pg_restore",
            [
                "--exit-on-error",
                "--single-transaction",
                "--no-owner",
                "--no-acl",
                "-d",
                "jinflow",
                file,
            ],
            as("jinflow_owner"),
        );
        console.log(`PASS Khôi phục dữ liệu, ${seconds(step)}.`);

        step = Date.now();
        const migration = spawnSync(java, ["-jar", jar, "migrate"], {
            env: application("jinflow_owner", 0),
            stdio: ["ignore", log, log],
            windowsHide: true,
        });
        if (migration.status !== 0)
            throw new Error(`Nâng cấp database thất bại. ${errors(work)}`);
        console.log(`PASS Nâng cấp và cấp quyền, ${seconds(step)}.`);

        step = Date.now();
        const port = await freePort();
        server = spawn(
            java,
            ["-jar", jar, "--spring.profiles.active=production"],
            {
                env: application("jinflow_runtime", port),
                stdio: ["ignore", log, log],
                windowsHide: true,
            },
        );
        let ready = false;
        for (
            let attempt = 0;
            attempt < 240 && !ready && server.exitCode === null;
            attempt++
        ) {
            await pause(500);
            ready = await fetch(
                `http://127.0.0.1:${port}/actuator/health/readiness`,
            )
                .then((response) => response.ok)
                .catch(() => false);
        }
        if (!ready) throw new Error(`Ứng dụng không sẵn sàng. ${errors(work)}`);
        console.log(
            `PASS Ứng dụng sẵn sàng bằng quyền chạy thật, ${seconds(step)}.`,
        );

        for (const [label, statement] of [
            ["đổi cấu trúc", "create table drill (id int)"],
            ["sửa nhật ký", "update audit_event set detail = detail"],
            ["xóa lịch sử đơn", "delete from approval_event"],
            ["sửa lịch sử nâng cấp", "delete from flyway_schema_history"],
        ]) {
            const attempt = execute(
                "psql",
                [...sql, "-c", statement],
                as("jinflow_runtime"),
            );
            if (
                attempt.status === 0 ||
                !/permission denied/.test(attempt.stderr)
            )
                throw new Error(`Quyền chạy thật không bị chặn khi ${label}.`);
        }
        console.log("PASS Quyền chạy thật không đổi được cấu trúc và lịch sử.");
        // Chỉ gửi ký tự ASCII, vì Windows đổi bảng mã của tham số dòng lệnh.
        const [version, accounts, requests, events] = run(
            "psql",
            [
                ...sql,
                "-At",
                "-F",
                ",",
                "-c",
                "select (select max(version::int) from flyway_schema_history where success and version::int < 9000), (select count(*) from user_account), (select count(*) from approval_request), (select count(*) from audit_event)",
            ],
            as("jinflow_owner"),
        )
            .trim()
            .split(",");
        console.log(
            `Dữ liệu sau khôi phục: phiên bản ${version}, ${accounts} tài khoản, ${requests} đơn, ${events} dòng nhật ký.`,
        );
        console.log(`Khôi phục ${basename(file)} đạt, tổng ${seconds(total)}.`);
    } finally {
        if (server && server.exitCode === null) {
            const exited = new Promise((done) => server.once("exit", done));
            server.kill();
            await Promise.race([exited, pause(10_000)]);
        }
        closeSync(log);
        if (started && existsSync(join(data, "postmaster.pid")))
            run("pg_ctl", ["stop", "-D", data, "-m", "immediate", "-w"]);
        rmSync(work, {
            recursive: true,
            force: true,
            maxRetries: 10,
            retryDelay: 500,
        });
    }
}

function errors(work) {
    return readFileSync(join(work, "app.log"), "utf8")
        .split(/\r?\n/)
        .filter((line) => /ERROR|Caused by|Exception/.test(line))
        .slice(-3)
        .join("\n")
        .slice(0, 1500);
}

try {
    const [action, file] = process.argv.slice(2);
    if (action === "backup") await backup();
    else if (action === "restore-check") await restoreCheck(file);
    else
        throw new Error(
            "Dùng node scripts/database.mjs backup|restore-check [file].",
        );
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
