// Tạo một Workspace mẫu để kiểm thử thủ công, qua API của ứng dụng đang chạy trên máy này.
// node scripts/demo-data.mjs          tạo lần đầu
// node scripts/demo-data.mjs --again  tạo thêm một Workspace mới với cùng các tài khoản
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";

const base = process.env.JINFLOW_DEMO_URL || "http://127.0.0.1:5174";
// Mật khẩu này nằm trong mã nguồn nên chỉ dùng được cho máy đang ngồi.
if (new URL(base).hostname !== "127.0.0.1")
    throw new Error("Chỉ tạo dữ liệu mẫu trên 127.0.0.1.");
const PASSWORD = "JinFlow-Thu-2026";
const again = process.argv.includes("--again");
const email = (name) => `${name}@example.test`;

const people = [
    // Tên đăng nhập, tên hiển thị, chức vụ, phòng ban, quản lý trực tiếp, vai trò
    ["quantri", "Quang Quản trị", null, null, null, ["TENANT_ADMIN"]],
    [
        "giamdoc",
        "Giang Giám đốc",
        "Giám đốc",
        "Ban Giám đốc",
        null,
        ["DEPARTMENT_HEAD"],
    ],
    [
        "truongphong",
        "Phong Trưởng phòng",
        "Trưởng phòng",
        "Kinh doanh",
        "giamdoc",
        ["DEPARTMENT_HEAD"],
    ],
    [
        "nhomtruong",
        "Nhàn Trưởng nhóm",
        "Trưởng nhóm",
        "Kinh doanh",
        "truongphong",
        [],
    ],
    ["nhanvien1", "An Nhân viên", "Nhân viên", "Kinh doanh", "nhomtruong", []],
    [
        "nhanvien2",
        "Bình Nhân viên",
        "Nhân viên",
        "Kinh doanh",
        "nhomtruong",
        [],
    ],
    [
        "ketoantruong",
        "Khánh Kế toán trưởng",
        "Trưởng phòng",
        "Kế toán",
        "giamdoc",
        ["DEPARTMENT_HEAD"],
    ],
    ["ketoan", "Tâm Kế toán", "Nhân viên", "Kế toán", "ketoantruong", []],
    ["nhansu", "Hạnh Nhân sự", "Trưởng phòng", "Nhân sự", "giamdoc", ["HR"]],
    ["nhanvienmoi", "Minh Nhân viên mới", "Nhân viên", "Kinh doanh", null, []],
];
const departments = [
    // Tên, phòng ban cha, trưởng phòng
    ["Ban Giám đốc", null, "giamdoc"],
    ["Kinh doanh", "Ban Giám đốc", "truongphong"],
    ["Kế toán", "Ban Giám đốc", "ketoantruong"],
    ["Nhân sự", "Ban Giám đốc", "nhansu"],
];

function session(address) {
    const jar = new Map();
    async function send(method, path, body) {
        const token = jar.get("XSRF-TOKEN");
        const response = await fetch(base + path, {
            method,
            headers: {
                "Content-Type": "application/json",
                Cookie: [...jar]
                    .map(([key, value]) => `${key}=${value}`)
                    .join("; "),
                ...(token && { "X-XSRF-TOKEN": token }),
            },
            body: body && JSON.stringify(body),
        });
        for (const cookie of response.headers.getSetCookie()) {
            const [pair] = cookie.split(";");
            jar.set(
                pair.slice(0, pair.indexOf("=")),
                pair.slice(pair.indexOf("=") + 1),
            );
        }
        return response;
    }
    async function call(method, path, body) {
        if (method !== "GET" && !jar.has("XSRF-TOKEN"))
            await send("GET", "/api/session");
        const response = await send(method, path, body);
        const text = await response.text();
        if (!response.ok) {
            let code = "";
            try {
                code = JSON.parse(text).code ?? "";
            } catch {
                // Không phải lỗi của ứng dụng, mã HTTP là đủ.
            }
            const error = new Error(
                `${method} ${path}: HTTP ${response.status} ${code}`,
            );
            error.status = response.status;
            throw error;
        }
        return text ? JSON.parse(text) : undefined;
    }
    return {
        call,
        login: (password) =>
            call("POST", "/api/session/login", { email: address, password }),
    };
}

function ask(question, hidden = false) {
    const terminal = createInterface({
        input: process.stdin,
        output: process.stdout,
        terminal: true,
    });
    return new Promise((done) => {
        terminal.question(question, (answer) => {
            terminal.close();
            if (hidden) process.stdout.write("\n");
            done(answer);
        });
        if (hidden) terminal._writeToOutput = () => {};
    });
}

async function platformAdmin() {
    const address =
        process.env.JINFLOW_DEMO_ADMIN_EMAIL ||
        (await ask("Email quản trị nền tảng: "));
    const password =
        process.env.JINFLOW_DEMO_ADMIN_PASSWORD ||
        (await ask("Mật khẩu (không hiện khi gõ): ", true));
    const admin = session(address.trim());
    const { account } = await admin.login(password).catch((error) => {
        throw error.status === 401
            ? new Error("Sai email hoặc mật khẩu.")
            : error;
    });
    if (!account.platformAdmin)
        throw new Error(
            "Tài khoản này không phải quản trị nền tảng nên không tạo được Workspace.",
        );
    return admin;
}

/** Định nghĩa của mẫu có sẵn trên giao diện, cùng cách tìm ô theo tên. */
function template(id) {
    const file = new URL(
        "../apps/backend/src/test/resources/templates.json",
        import.meta.url,
    );
    const { definition } = JSON.parse(readFileSync(file, "utf8")).find(
        (item) => item.id === id,
    );
    const field = (label) =>
        definition.fields.find((item) => item.label === label);
    return { definition, field };
}

const today = (days = 0) =>
    new Date(Date.now() + days * 86_400_000).toLocaleDateString("sv-SE", {
        timeZone: "Asia/Ho_Chi_Minh",
    });

async function main() {
    try {
        await fetch(`${base}/api/session`);
    } catch {
        throw new Error(
            "JinFlow chưa chạy. Mở terminal khác và chạy node scripts/jinflow.mjs start trước.",
        );
    }
    if (!again) {
        const existing = await session(email("quantri"))
            .login(PASSWORD)
            .catch(() => undefined);
        if (existing?.workspaces.length)
            throw new Error(
                "Đã có dữ liệu mẫu. Thêm --again để tạo một Workspace mới với cùng tài khoản.",
            );
    }
    const platform = await platformAdmin();
    const name = again
        ? `Công ty Thử nghiệm ${new Date().toLocaleString("sv-SE").slice(5, 16)}`
        : "Công ty Thử nghiệm";
    const created = await platform.call("POST", "/api/platform/workspaces", {
        name,
        adminEmail: email("quantri"),
    });
    const api = `/api/workspaces/${created.workspace.id}`;

    const sessions = {};
    async function join(login, displayName, token) {
        await session(email(login)).call("POST", "/api/invitations/accept", {
            token,
            displayName,
            password: PASSWORD,
        });
        sessions[login] = session(email(login));
        await sessions[login].login(PASSWORD);
    }
    const [[firstLogin, firstName]] = people;
    await join(firstLogin, firstName, created.invitation.token);
    const admin = sessions[firstLogin];
    for (const [login, displayName, , , , roles] of people.slice(1)) {
        const { token } = await admin.call("POST", `${api}/invitations`, {
            email: email(login),
            roles,
        });
        await join(login, displayName, token);
    }
    const found = await admin.call("GET", `${api}/members`);
    const members = new Map(
        (found.items ?? found).map((item) => [item.email, item.id]),
    );
    const member = (login) => (login ? members.get(email(login)) : null);

    const positionIds = new Map();
    for (const title of new Set(
        people.map(([, , position]) => position).filter(Boolean),
    ))
        positionIds.set(
            title,
            (await admin.call("POST", `${api}/positions`, { name: title })).id,
        );
    const departmentIds = new Map();
    for (const [title, parent, head] of departments) {
        const { id } = await admin.call("POST", `${api}/departments`, {
            name: title,
            parentId: departmentIds.get(parent) ?? null,
            headId: member(head),
        });
        departmentIds.set(title, id);
    }
    for (const [login, , position, department, manager] of people.slice(1))
        await admin.call(
            "PUT",
            `${api}/assignments/${member(login)}/${today()}`,
            {
                departmentId: departmentIds.get(department),
                positionId: positionIds.get(position),
                managerId: member(manager),
            },
        );

    // Đơn từ 50 triệu lên tới Giám đốc thay vì quay lại trưởng phòng.
    const purchase = template("purchase");
    purchase.definition.steps.find(
        (step) => step.branches,
    ).branches[0].steps[1] = {
        kind: "HEAD_OF",
        departmentId: departmentIds.get("Ban Giám đốc"),
    };
    const overtime = template("overtime");
    async function publish(title, { definition }) {
        const { code } = await admin.call("POST", `${api}/form-types`, {
            name: title,
            definition,
        });
        await admin.call("POST", `${api}/form-types/${code}/publish`, {
            revision: 1,
        });
        return code;
    }
    const purchaseType = await publish("Đề nghị mua hàng", purchase);
    const overtimeType = await publish("Đăng ký làm thêm giờ", overtime);

    const submit = async (login, requestType, data) =>
        (
            await sessions[login].call("POST", `${api}/form-requests`, {
                key: randomUUID(),
                requestType,
                release: 1,
                data,
            })
        ).id;
    async function decide(login, id, decision, reason) {
        const { request } = await sessions[login].call(
            "GET",
            `${api}/requests/${id}`,
        );
        await sessions[login].call("POST", `${api}/requests/${id}/decision`, {
            version: request.version,
            decision,
            reason,
        });
    }
    const items = purchase.field("Hàng hóa, dịch vụ cần mua");
    const [what, count, price] = items.columns.map(({ id }) => id);
    const buy = (rows, why) => ({
        [items.id]: JSON.stringify(
            rows.map((row) => ({
                [what]: row[0],
                [count]: row[1],
                [price]: row[2],
            })),
        ),
        [purchase.field("Ngày cần có").id]: today(14),
        [purchase.field("Lý do mua").id]: why,
    });
    await submit(
        "nhanvien1",
        purchaseType,
        buy([["Ghế xoay", "3", "4000000"]], "Thay ghế hỏng"),
    );
    const small = await submit(
        "nhanvien2",
        purchaseType,
        buy(
            [
                ["Chuột máy tính", "2", "350000"],
                ["Bàn phím", "2", "600000"],
            ],
            "Cấp cho nhân viên",
        ),
    );
    await decide("nhomtruong", small, "APPROVE");
    const large = await submit(
        "nhanvien2",
        purchaseType,
        buy([["Máy tính xách tay", "3", "20000000"]], "Trang bị cho nhóm"),
    );
    await decide("nhomtruong", large, "APPROVE");
    const extra = await submit("nhanvien1", overtimeType, {
        [overtime.field("Ngày làm thêm").id]: today(3),
        [overtime.field("Số giờ").id]: "6",
        [overtime.field("Hình thức bù").id]:
            overtime.field("Hình thức bù").options[0].id,
        [overtime.field("Nội dung công việc").id]:
            "Chuẩn bị hội nghị khách hàng",
    });
    await decide("nhomtruong", extra, "RETURN", "Giảm xuống còn 3 giờ");

    console.log(`\nĐã tạo ${name}. Mật khẩu chung: ${PASSWORD}\n`);
    console.table(
        people.map(
            ([login, displayName, position, department, manager, roles]) => ({
                "Đăng nhập": email(login),
                Tên: displayName,
                "Chức vụ": position ?? "",
                "Phòng ban": department ?? "",
                "Quản lý": manager ?? "",
                "Vai trò": roles.join(", "),
            }),
        ),
    );
}

main()
    .catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
    })
    // Bàn phím còn mở sẽ giữ tiến trình lại sau khi đã xong.
    .finally(() => process.stdin.destroy());
