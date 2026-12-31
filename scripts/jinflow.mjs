import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const backend = join(root, "apps", "backend");
const frontend = join(root, "apps", "frontend");
const jar = join(backend, "target", "jinflow-backend-0.1.0-SNAPSHOT.jar");
const windows = process.platform === "win32";
const npm = windows ? "npm.cmd" : "npm";
const mvn = windows ? "mvnw.cmd" : "./mvnw";
const backendPort = 8081;
const frontendPort = 5174;

function localHome(required = true) {
    const value = process.env.JINFLOW_LOCAL_HOME;
    if (!value && !required) return undefined;
    if (!value || !isAbsolute(value) || !existsSync(value)) {
        throw new Error(
            "Đặt JINFLOW_LOCAL_HOME thành đường dẫn tuyệt đối tới hạ tầng hiện có.",
        );
    }
    const home = realpathSync(value);
    const fromRepo = relative(realpathSync(root), home);
    if (
        !fromRepo ||
        (!isAbsolute(fromRepo) &&
            fromRepo !== ".." &&
            !fromRepo.startsWith(`..${sep}`))
    ) {
        throw new Error("JINFLOW_LOCAL_HOME phải nằm ngoài repository.");
    }
    return home;
}

function cleanEnvironment() {
    return Object.fromEntries(
        Object.entries(process.env).filter(
            ([key]) =>
                !/(?:JINFLOW_(?:TEST_)?DB_PASSWORD|JINFLOW_BOOTSTRAP_ADMIN_PASSWORD|PGPASSWORD|PGPASSFILE)$/i.test(
                    key,
                ),
        ),
    );
}

function javaEnvironment(home) {
    const env = cleanEnvironment();
    if (home) {
        const portableJava = join(home, "tools", "jdk21.0.13_1");
        if (existsSync(portableJava)) env.JAVA_HOME = portableJava;
        if (!env.MAVEN_USER_HOME)
            env.MAVEN_USER_HOME = join(home, "maven-home");
        mkdirSync(env.MAVEN_USER_HOME, { recursive: true });
    }
    if (env.JINFLOW_JAVA_HOME) env.JAVA_HOME = env.JINFLOW_JAVA_HOME;
    return env;
}

function run(command, args, cwd, env, capture = false) {
    // Windows needs cmd.exe for the official batch entry points. Arguments used here
    // are fixed except Maven's cache path, which comes from the local home.
    const batch = windows && command.endsWith(".cmd");
    const shellWrapper = !windows && command === "./mvnw";
    const result = spawnSync(
        batch
            ? process.env.ComSpec || "cmd.exe"
            : shellWrapper
              ? "sh"
              : command,
        batch
            ? ["/d", "/c", command, ...args]
            : shellWrapper
              ? [command, ...args]
              : args,
        {
            cwd,
            env,
            windowsHide: true,
            encoding: "utf8",
            stdio: capture ? ["ignore", "pipe", "pipe"] : "inherit",
        },
    );
    if (result.status !== 0) {
        throw new Error(
            `${command} không chạy thành công (${result.error?.code ?? result.status ?? "interrupted"}).`,
        );
    }
    return result.stdout;
}

function mavenArgs(home, ...goals) {
    if (windows && home && /["%&|<>^!\r\n]/.test(home)) {
        throw new Error(
            "Đường dẫn Maven cache chứa ký tự không an toàn cho cmd.exe.",
        );
    }
    return [
        "-C",
        "-B",
        "-ntp",
        ...(home
            ? [`-Dmaven.repo.local=${join(home, "maven-repository")}`]
            : []),
        ...goals,
    ];
}

function database(home, label) {
    const test = label === "test";
    return {
        directory: join(home, "data", label),
        log: join(home, "logs", `${label}-postgres.log`),
        port: test ? 55442 : 55441,
        name: test ? "jinflow_test" : "jinflow",
        user: test ? "jinflow_test" : "jinflow_app",
        secret: join(home, "credentials", `${label}.dpapi`),
        ctl: join(
            home,
            "tools",
            "postgresql",
            "bin",
            windows ? "pg_ctl.exe" : "pg_ctl",
        ),
    };
}

function databasePassword(db, variable) {
    const supplied = process.env[variable];
    if (supplied) return supplied;
    if (!windows || !existsSync(db.secret)) {
        throw new Error(
            `Thiếu credential. Nhập ${variable} trong terminal theo README.`,
        );
    }
    try {
        const password = run(
            "powershell.exe",
            [
                "-NoLogo",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "$token = (Get-Content -LiteralPath $env:JINFLOW_DPAPI_FILE -Raw).Trim(); $secret = ConvertTo-SecureString $token; [Console]::Write([Net.NetworkCredential]::new('', $secret).Password)",
            ],
            root,
            { ...cleanEnvironment(), JINFLOW_DPAPI_FILE: db.secret },
            true,
        );
        if (!password) throw new Error("Empty DPAPI value.");
        return password;
    } catch {
        throw new Error(
            `Windows user hiện tại không đọc được DPAPI. Nhập ${variable} theo README.`,
        );
    }
}

async function requireFree(port) {
    await new Promise((resolvePort, reject) => {
        const probe = createServer();
        probe.once("error", (error) =>
            reject(new Error(`Cổng ${port} không khả dụng (${error.code}).`)),
        );
        probe.listen(port, "127.0.0.1", () => probe.close(resolvePort));
    });
}

function postmasterPid(db) {
    const pidFile = join(db.directory, "postmaster.pid");
    return existsSync(pidFile)
        ? readFileSync(pidFile, "utf8").split(/\r?\n/)[0]
        : undefined;
}

async function startDatabase(db) {
    if (!existsSync(db.ctl) || !existsSync(join(db.directory, "PG_VERSION"))) {
        throw new Error(
            `Thiếu binaries hoặc cluster ${db.name}. Xem README để khởi tạo.`,
        );
    }
    if (postmasterPid(db))
        throw new Error(
            `Cluster ${db.name} đã chạy hoặc cần kiểm tra postmaster.pid.`,
        );
    await requireFree(db.port);
    mkdirSync(resolve(db.log, ".."), { recursive: true });
    run(
        db.ctl,
        [
            "start",
            "-D",
            db.directory,
            "-l",
            db.log,
            "-o",
            `-h 127.0.0.1 -p ${db.port}`,
            "-w",
            "-t",
            "30",
        ],
        root,
        cleanEnvironment(),
    );
    const pid = postmasterPid(db);
    if (!pid || !/^\d+$/.test(pid))
        throw new Error(`Không xác định được postmaster của ${db.name}.`);
    return () => {
        const current = postmasterPid(db);
        if (!current) return;
        if (current !== pid)
            throw new Error(
                `PID của ${db.name} đã thay đổi. Kiểm tra cluster trước khi dừng.`,
            );
        run(
            db.ctl,
            ["stop", "-D", db.directory, "-m", "fast", "-w", "-t", "30"],
            root,
            cleanEnvironment(),
        );
    };
}

function startChild(command, args, cwd, env) {
    const child = spawn(command, args, { cwd, env, stdio: "inherit" });
    const exited = new Promise((resolveExit) => {
        child.once("error", () =>
            resolveExit(`${command} không thể khởi động.`),
        );
        child.once("exit", (code, signal) =>
            resolveExit(`${command} đã thoát (${code ?? signal}).`),
        );
    });
    return {
        exited,
        async stop() {
            if (
                child.exitCode !== null ||
                child.signalCode !== null ||
                !child.pid
            )
                return;
            // A foreground Ctrl+C can already have reached the child. Give it time to close.
            if (await Promise.race([exited, pause(1500, "")])) return;
            child.kill();
            if (!(await Promise.race([exited, pause(5000, "")]))) {
                throw new Error(
                    `PID ${child.pid} chưa dừng. Kiểm tra đúng process trước khi thao tác.`,
                );
            }
        },
    };
}

async function waitForHttp(url, child, signal) {
    for (let attempt = 0; attempt < 60; attempt++) {
        if (signal.aborted) throw new Error("Đã dừng quá trình khởi động.");
        const failure = await Promise.race([
            child.exited,
            fetch(url, {
                signal: AbortSignal.any([signal, AbortSignal.timeout(1000)]),
            })
                .then((response) => (response.ok ? "" : undefined))
                .catch(() => undefined),
        ]);
        if (failure === "") return;
        if (failure) throw new Error(failure);
        await pause(500);
    }
    throw new Error(`Không nhận được phản hồi sẵn sàng tại ${url}.`);
}

async function startStack(home) {
    if (
        !existsSync(jar) ||
        !existsSync(join(frontend, "node_modules", "vite", "bin", "vite.js"))
    ) {
        throw new Error("Chạy node scripts/jinflow.mjs build trước.");
    }
    await requireFree(backendPort);
    await requireFree(frontendPort);
    const db = database(home, "application");
    const env = javaEnvironment(home);
    const java = env.JAVA_HOME
        ? join(env.JAVA_HOME, "bin", windows ? "java.exe" : "java")
        : "java";
    const password = databasePassword(db, "JINFLOW_DB_PASSWORD");
    delete process.env.JINFLOW_DB_PASSWORD;
    // Chỉ Java nhận mật khẩu khởi tạo quản trị nền tảng đầu tiên.
    const bootstrapPassword = process.env.JINFLOW_BOOTSTRAP_ADMIN_PASSWORD;
    delete process.env.JINFLOW_BOOTSTRAP_ADMIN_PASSWORD;
    const shutdown = new AbortController();
    const interrupt = () => shutdown.abort();
    const terminal = process.stdin.isTTY
        ? createInterface({ input: process.stdin })
        : undefined;
    terminal?.on("line", (line) => {
        if (line.trim() === "stop") interrupt();
    });
    terminal?.on("SIGINT", interrupt);
    process.on("SIGINT", interrupt);
    process.on("SIGTERM", interrupt);
    const cleanup = [];
    try {
        cleanup.push(await startDatabase(db));
        if (shutdown.signal.aborted) return;
        const server = startChild(
            java,
            ["-jar", jar, "--spring.profiles.active=local"],
            backend,
            {
                ...env,
                JINFLOW_HTTP_PORT: String(backendPort),
                JINFLOW_DB_URL: `jdbc:postgresql://127.0.0.1:${db.port}/${db.name}`,
                JINFLOW_DB_USER: db.user,
                JINFLOW_DB_PASSWORD: password,
                ...(bootstrapPassword && {
                    JINFLOW_BOOTSTRAP_ADMIN_PASSWORD: bootstrapPassword,
                }),
            },
        );
        cleanup.push(server.stop);
        await waitForHttp(
            `http://127.0.0.1:${backendPort}/actuator/health/readiness`,
            server,
            shutdown.signal,
        );
        const client = startChild(
            process.execPath,
            [join(frontend, "node_modules", "vite", "bin", "vite.js")],
            frontend,
            {
                ...cleanEnvironment(),
                JINFLOW_BACKEND_TARGET: `http://127.0.0.1:${backendPort}`,
            },
        );
        cleanup.push(client.stop);
        const url = `http://127.0.0.1:${frontendPort}`;
        await waitForHttp(
            `${url}/actuator/health/readiness`,
            client,
            shutdown.signal,
        );
        console.log(
            `JinFlow sẵn sàng tại ${url}. Nhập stop hoặc nhấn Ctrl+C để dừng stack này.`,
        );
        const failure = await Promise.race([
            server.exited,
            client.exited,
            new Promise((done) => {
                if (shutdown.signal.aborted) done(undefined);
                else
                    shutdown.signal.addEventListener(
                        "abort",
                        () => done(undefined),
                        { once: true },
                    );
            }),
        ]);
        if (failure && !shutdown.signal.aborted) throw new Error(failure);
    } finally {
        terminal?.close();
        for (const stop of cleanup.reverse()) {
            try {
                await stop();
            } catch (error) {
                process.exitCode = 1;
                console.error(error.message);
            }
        }
        process.off("SIGINT", interrupt);
        process.off("SIGTERM", interrupt);
    }
}

async function verify(home) {
    const env = javaEnvironment(home);
    const supplied = process.env.JINFLOW_TEST_DB_PASSWORD;
    delete process.env.JINFLOW_TEST_DB_PASSWORD;
    const db = supplied ? undefined : database(localHome(), "test");
    const stop = db ? await startDatabase(db) : undefined;
    try {
        run(
            mvn,
            mavenArgs(home, "-P", "integration", "clean", "verify"),
            backend,
            {
                ...env,
                JINFLOW_TEST_DB_URL: db
                    ? `jdbc:postgresql://127.0.0.1:${db.port}/${db.name}`
                    : env.JINFLOW_TEST_DB_URL,
                JINFLOW_TEST_DB_USER: db ? db.user : env.JINFLOW_TEST_DB_USER,
                JINFLOW_TEST_DB_PASSWORD: db
                    ? databasePassword(db, "JINFLOW_TEST_DB_PASSWORD")
                    : supplied,
            },
        );
        run(
            npm,
            ["ci", "--no-fund", "--no-audit"],
            frontend,
            cleanEnvironment(),
        );
        for (const goal of ["format:check", "lint", "test", "build"]) {
            run(npm, ["run", goal], frontend, cleanEnvironment());
        }
    } finally {
        stop?.();
    }
}

/** Chạy được khi stack đang mở. Khi stack đã dừng thì chỉ bật database trong lúc sao lưu. */
async function databaseCommand(home, action, file) {
    const db = database(home, "application");
    const env = {
        ...javaEnvironment(home),
        JINFLOW_PG_BIN: resolve(db.ctl, ".."),
        JINFLOW_BACKUP_DIR:
            process.env.JINFLOW_BACKUP_DIR || join(home, "backups", "daily"),
    };
    const script = join(root, "scripts", "database.mjs");
    if (action === "restore-check") {
        run(
            process.execPath,
            [script, action, ...(file ? [resolve(file)] : [])],
            root,
            env,
        );
        return;
    }
    const stop = postmasterPid(db) ? undefined : await startDatabase(db);
    try {
        run(process.execPath, [script, action], root, {
            ...env,
            PGHOST: "127.0.0.1",
            PGPORT: String(db.port),
            PGDATABASE: db.name,
            PGUSER: db.user,
            PGPASSWORD: databasePassword(db, "JINFLOW_DB_PASSWORD"),
        });
    } finally {
        stop?.();
    }
}

try {
    const action = process.argv[2];
    if (action === "start") {
        await startStack(localHome());
    } else if (action === "verify") {
        await verify(localHome(false));
    } else if (action === "backup" || action === "restore-check") {
        await databaseCommand(localHome(), action, process.argv[3]);
    } else if (action === "build") {
        const home = localHome(false);
        run(mvn, mavenArgs(home, "package"), backend, javaEnvironment(home));
        run(
            npm,
            ["ci", "--no-fund", "--no-audit"],
            frontend,
            cleanEnvironment(),
        );
        run(npm, ["run", "build"], frontend, cleanEnvironment());
    } else if (action === "check") {
        const home = localHome();
        console.log(`Node ${process.version}`);
        run(npm, ["--version"], frontend, cleanEnvironment());
        run(mvn, ["-v"], backend, javaEnvironment(home));
        for (const label of ["application", "test"]) {
            const db = database(home, label);
            run(db.ctl, ["--version"], root, cleanEnvironment());
            if (!existsSync(join(db.directory, "PG_VERSION")))
                throw new Error(`Thiếu cluster ${label}.`);
            await requireFree(db.port);
        }
        await requireFree(backendPort);
        await requireFree(frontendPort);
        console.log("Các cổng JinFlow local đều trống.");
    } else {
        throw new Error(
            "Dùng node scripts/jinflow.mjs check|build|start|verify|backup|restore-check.",
        );
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
