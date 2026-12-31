// Công ty và con người trong dữ liệu giả. Tách riêng để tờ đơn, sơ đồ duyệt và danh sách đơn cùng dùng.
// Trang Thành viên sửa thẳng vào đây rồi vẽ lại, nên mọi trang thấy ngay. Tải lại là về ban đầu.
import { fold } from "@/lib/text";
import type { Role } from "../session/session";

export const company = "Công ty Cổ phần Mẫu";
export const companyTax = "0000000000";
export const today = "28/12/2026";

/** Vai trò trong bản phác thảo: thêm Kiểm soát và Xem toàn công ty so với bản đang chạy. */
export type Duty = Role | "AUDITOR" | "OVERSEER";
export const dutyLabels: Record<Duty, string> = {
    TENANT_ADMIN: "Quản trị hệ thống",
    HR: "Nhân sự",
    AUDITOR: "Kiểm soát",
    OVERSEER: "Xem toàn công ty",
    DEPARTMENT_HEAD: "Trưởng phòng",
};
/** Mỗi vai trò làm được gì, viết dưới ô tích. */
export const dutyNotes: Partial<Record<Duty, string>> = {
    TENANT_ADMIN: "Thành viên, loại đơn, gỡ đơn kẹt. Không đọc được nội dung đơn.",
    HR: "Phép năm và lịch làm việc.",
    AUDITOR: "Chỉ xem Nhật ký, để kiểm tra việc quản trị đã làm.",
    OVERSEER: "Theo dõi đơn của mọi phòng ban, mở được đơn chi tiền.",
};
/** Vai trò tích tay. Trưởng phòng tự theo mục Phòng ban. */
export const givenDuties: Duty[] = ["TENANT_ADMIN", "HR", "AUDITOR", "OVERSEER"];
export const dutyText = (roles: readonly Duty[]) =>
    roles.map((role) => dutyLabels[role]).join(", ") || "Thành viên";

export type Person = {
    id: string;
    name: string;
    title: string;
    /** Trống khi chưa được xếp phòng ban. */
    dept: string | null;
    manager: string | null;
    email: string;
    /** Vai trò quản trị giao tay. Trưởng phòng thì suy ra từ phòng ban, xem rolesOf. */
    roles: Duty[];
    /** Ngày nghỉ việc. Trống là đang làm việc. */
    off?: string;
    /** Ngày tạm khóa tài khoản. Vẫn là nhân viên, chỉ không đăng nhập được. */
    locked?: string;
    /** Vừa thêm trong lúc thử. */
    added?: boolean;
};
const taken = new Set<string>();
/** Thư giả: tên rồi họ. Trùng thì thêm số. */
export function mailOf(name: string) {
    const words = fold(name).split(" ");
    const base = `${words.at(-1)}.${words[0]}`;
    let mail = base;
    for (let at = 2; taken.has(mail); at++) mail = `${base}${at}`;
    taken.add(mail);
    return `${mail}@congtymau.example`;
}
const firstRoles: Record<string, Duty[]> = {
    thanh: ["OVERSEER"],
    giang: ["AUDITOR", "OVERSEER"],
    phong: ["TENANT_ADMIN"],
    duy: ["TENANT_ADMIN"],
    ha: ["HR"],
};
export const keyPeople: Person[] = [
    ["thanh", "Đinh Công Thành", "Chủ tịch", "Ban Giám đốc", null],
    ["giang", "Vũ Hương Giang", "Giám đốc", "Ban Giám đốc", "thanh"],
    ["phong", "Trần Minh Phong", "Trưởng phòng", "Hành chính", "giang"],
    ["khanh", "Lê Quốc Khánh", "Kế toán trưởng", "Kế toán", "giang"],
    ["mai", "Hoàng Thu Mai", "Trưởng phòng", "Mua hàng", "giang"],
    ["oanh", "Đỗ Thị Oanh", "Kế toán thanh toán", "Kế toán", "khanh"],
    ["linh", "Trịnh Khánh Linh", "Kế toán viên", "Kế toán", "khanh"],
    ["nhan", "Phạm Thanh Nhàn", "Trưởng nhóm", "Hành chính", "phong"],
    ["an", "Nguyễn Hoài An", "Nhân viên", "Hành chính", "nhan"],
    ["phuc", "Bùi Ngọc Phúc", "Nhân viên lái xe", "Hành chính", "phong"],
    ["son", "Lê Văn Sơn", "Chuyên viên pháp chế", "Hành chính", "phong"],
    [
        "anh",
        "Công Tằng Tôn Nữ Hoàng Phương Quỳnh Anh",
        "Chuyên viên truyền thông nội bộ",
        "Hành chính",
        "phong",
    ],
    ["quan", "Đặng Minh Quân", "Nhân viên mới", null, "phong"],
    ["ha", "Ngô Thu Hà", "Chuyên viên nhân sự", "Nhân sự", "giang"],
    ["tuan", "Phan Anh Tuấn", "Kỹ sư hệ thống", "CNTT", "giang"],
    ["duy", "Lý Đức Duy", "Kỹ thuật viên", "CNTT", "tuan"],
].map(([id, name, title, dept, manager]) => ({
    id: id!,
    name: name!,
    title: title!,
    dept: dept ?? null,
    manager: manager ?? null,
    email: mailOf(name!),
    roles: firstRoles[id!] ?? [],
}));
const last = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Vũ", "Ngô"];
const middle = ["Thị", "Văn", "Minh", "Ngọc", "Đức"];
const first = ["Bình", "Châu", "Dũng", "Hà", "Lan", "Long", "Nam", "Tâm"];
export const departments = [
    "Ban Giám đốc",
    "Hành chính",
    "Kế toán",
    "Mua hàng",
    "Kinh doanh miền Bắc",
    "Kinh doanh miền Nam",
    "Kho vận",
    "Xưởng 1",
    "Xưởng 2",
    "Nhân sự",
    "CNTT",
    "Khối Kinh doanh",
    "Khối Sản xuất",
];
/** Phòng cha. Không có tên ở đây là đứng ngoài cùng. */
export const parents: Record<string, string> = {
    "Kinh doanh miền Bắc": "Khối Kinh doanh",
    "Kinh doanh miền Nam": "Khối Kinh doanh",
    "Kho vận": "Khối Sản xuất",
    "Xưởng 1": "Khối Sản xuất",
    "Xưởng 2": "Khối Sản xuất",
};
/** Phòng ban đã ngừng dùng. */
export const closed: string[] = [];
/** Năm người đầu là trưởng phòng của năm phòng sau. Đúng ba người chưa có phòng ban và quản lý. */
export const people: Person[] = [
    ...keyPeople,
    ...Array.from({ length: 108 }, (_, i): Person => {
        const lost = i % 36 === 35;
        const name = `${last[(i * 3) % 7]} ${middle[(i * 2) % 5]} ${first[(i * 5) % 8]}`;
        return {
            id: `nv${i}`,
            name,
            title: i < 5 ? "Trưởng phòng" : "Nhân viên",
            dept: lost ? null : departments[4 + (i % 5)]!,
            manager: lost ? null : i < 5 ? "giang" : `nv${i % 5}`,
            email: mailOf(name),
            roles: [],
        };
    }),
];
/** Thêm người cho lúc nhiều dữ liệu, để công ty có khoảng 1.000 người. */
const crowdMiddle = ["Thu", "Quốc", "Thanh", "Hữu", "Khánh", "Gia", "Bảo", "Hồng", "Xuân", "Anh", "Tuấn"];
const crowdFirst = ["An", "Chi", "Cường", "Giang", "Hiếu", "Hòa", "Khoa", "Linh", "Mai", "Nga", "Phúc", "Quyên", "Sơn", "Thảo", "Trang", "Tùng", "Vy"];
export const crowd: Person[] = Array.from({ length: 880 }, (_, i) => {
    const name = `${last[i % 7]} ${crowdMiddle[i % 11]} ${crowdFirst[i % 17]}`;
    return {
        id: `cn${i}`,
        name,
        title: i % 5 > 1 ? "Công nhân" : "Nhân viên",
        dept: departments[4 + (i % 5)]!,
        manager: `nv${i % 5}`,
        email: mailOf(name),
        roles: [],
    };
});
/** Người đang dùng. Thanh phác thảo đổi được để xem với vai khác. */
export let me = "phong";
export const setMe = (id: string) => {
    me = id;
};
/** Người đứng đầu công ty, nên không có quản lý là đúng. */
export const chief = { id: "thanh" };
/** Phòng ban còn dùng, để chọn ở mọi nơi. */
export const openDepts = () =>
    departments.filter((dept) => !closed.includes(dept));
/** Phòng này và mọi phòng con. */
export const deptsUnder = (dept: string): string[] => [
    dept,
    ...departments
        .filter((one) => parents[one] === dept)
        .flatMap(deptsUnder),
];
/** Mọi người của trang quản trị. Lúc trống chỉ còn tôi và người vừa thêm. */
export const roster = (amount: "normal" | "empty" | "many") =>
    amount === "many"
        ? [...people, ...crowd]
        : amount === "empty"
          ? people.filter(({ id, added }) => id === me || added)
          : people;
/** Những người quản trị đã cho phép duyệt thay. */
export const standIns = [
    "thanh",
    "giang",
    "khanh",
    "mai",
    "phong",
    "nhan",
    "oanh",
];
/** Chỗ chưa có người: bước này chờ quản trị chọn. */
export const nobody: Person = {
    id: "?",
    name: "Quản trị chọn người",
    title: "Chưa có người",
    dept: null,
    manager: null,
    email: "",
    roles: [],
};
const byId = new Map([nobody, ...people, ...crowd].map((one) => [one.id, one]));
export const person = (id: string) => byId.get(id)!;
export function addPerson(one: Person) {
    people.push(one);
    byId.set(one.id, one);
}
/** Những người đang làm việc, để chọn vào đơn, sơ đồ duyệt và nhờ duyệt thay. */
export const staff = () => people.filter(({ off }) => !off);

/* ---------- Nộp hộ ---------- */

export type Behalf = {
    /** Không ai, quản lý nộp cho người của mình, hoặc những người được chỉ định. */
    mode: "none" | "manager" | "chosen";
    ids: string[];
};
export const behalfNames: Record<Behalf["mode"], string> = {
    none: "Không",
    manager: "Quản lý nộp cho người của mình",
    chosen: "Người được chỉ định",
};
export const behalfOf = (type: string): Behalf =>
    // Ai nhận tạm ứng thì người đó quyết toán.
    type.startsWith("contract") || type.startsWith("settle")
        ? { mode: "none", ids: [] }
        : type.startsWith("supplies")
          ? { mode: "chosen", ids: ["phong", "nhan"] }
          : { mode: "manager", ids: [] };
/** Người này có dưới quyền người kia không, tính qua mọi cấp. */
export const under = (id: string, boss: string): boolean => {
    const { manager } = person(id);
    return Boolean(manager) && (manager === boss || under(manager!, boss));
};
/** Tôi nộp hộ được cho những ai. */
export const behalfPeople = ({ mode, ids }: Behalf) =>
    staff().filter(
        ({ id }) =>
            id !== me &&
            (mode === "manager"
                ? under(id, me)
                : mode === "chosen" && ids.includes(me)),
    );

/** Trưởng phòng của từng phòng ban. */
export const heads: Record<string, string> = {
    "Ban Giám đốc": "giang",
    "Hành chính": "phong",
    "Kế toán": "khanh",
    "Mua hàng": "mai",
    "Nhân sự": "ha",
    CNTT: "tuan",
    "Khối Kinh doanh": "giang",
    "Khối Sản xuất": "giang",
    ...Object.fromEntries(
        departments.slice(4, 9).map((dept, at) => [dept, `nv${at}`]),
    ),
};
export const headOf = (dept: string | null) =>
    dept ? heads[dept] : undefined;

export function setHead(dept: string, id: string) {
    heads[dept] = id;
}
/** Người này đang là trưởng những phòng nào. */
export const leadsOf = (id: string) =>
    person(id).off ? [] : openDepts().filter((dept) => heads[dept] === id);
/** Vai trò được giao, kèm Trưởng phòng nếu đang đứng đầu một phòng. */
export const rolesOf = ({ id, roles }: Person): Duty[] =>
    leadsOf(id).length ? [...roles, "DEPARTMENT_HEAD"] : roles;
const has = (id: string, role: Duty) => person(id).roles.includes(role);
export const isAdmin = (id: string) => has(id, "TENANT_ADMIN");
export const isHr = (id: string) => has(id, "HR");
/** Theo dõi đơn của cả công ty. */
export const isOverseer = (id: string) => has(id, "OVERSEER");
/** Xem được Nhật ký: quản trị và người kiểm soát. */
export const seesJournal = (id: string) => isAdmin(id) || has(id, "AUDITOR");
/** Mở được Phép năm và lịch làm việc. */
export const seesPolicy = (id: string) => isAdmin(id) || isHr(id);
/** Vì sao tôi không sửa được phép của người này. Trống là sửa được. */
export const policyBlock = (id: string) =>
    id === me
        ? isHr(me)
            ? "Bạn không tự sửa phép của mình. Phép của người Nhân sự do quản trị hệ thống sửa."
            : "Bạn không tự sửa phép của mình. Nhờ Nhân sự sửa."
        : isHr(id) && !isAdmin(me)
          ? "Phép của người Nhân sự do quản trị hệ thống sửa."
          : undefined;

/* ---------- Chức vụ ---------- */

export type Title = {
    name: string;
    /** Làm kế toán, nên được giữ bước kiểm tra đơn chi tiền. */
    accounting?: boolean;
    /** Đã ngừng dùng. */
    off?: boolean;
    /** Tên cũ, vì đơn đã gửi còn ghi tên cũ. */
    aliases?: string[];
};
/** Danh sách chức vụ. Người và loại đơn chỉ chọn trong này. */
export const titles: Title[] = [
    ...new Set([...people, ...crowd].map(({ title }) => title)),
].map((name) => ({ name, accounting: name.startsWith("Kế toán") }));
export const titleOf = (name: string) =>
    titles.find((one) => one.name === name) ??
    titles.find(({ aliases }) => aliases?.includes(name));
/** Ai giữ một chức vụ. */
export function holdersOf(title: string) {
    const name = titleOf(title)?.name ?? title;
    return staff().filter((one) => one.title === name);
}
export const isAccountant = (id?: string) =>
    Boolean(id && titleOf(person(id)?.title ?? "")?.accounting);

/** Quản trị không tự giao cho mình chức vụ hay phòng ban. */
export const selfBlock = (id: string) =>
    id === me ? "là chính bạn, nhờ quản trị khác" : undefined;
/** Vì sao người này không làm quản lý của người kia được. */
export function managerBlock(id: string, boss: string) {
    if (id === boss) return "không tự quản lý chính mình";
    if (person(boss).off) return "đã nghỉ việc";
    return under(boss, id)
        ? `đang dưới quyền ${person(id).name}, chọn vào sẽ thành vòng`
        : undefined;
}
export const lacksDept = ({ off, dept }: Person) => !off && !dept;
export const lacksManager = ({ off, manager, id }: Person) =>
    !off && !manager && id !== chief.id;
export const everyone = () => [...people, ...crowd];

/** Chữ ký giả bằng nét đơn giản, khung 200 x 80. Người không có tên ở đây là chưa có chữ ký. */
export const signatures: Record<string, string> = {
    thanh: "M12 50C30 10 44 14 40 44S24 66 34 50 70 22 74 38 60 62 78 46 104 30 108 44 126 48 188 28M30 64C80 56 130 56 176 60",
    giang: "M50 26C34 14 14 30 18 48S50 58 50 42C50 70 36 78 26 70M58 44C70 28 76 34 72 46S88 50 94 38 104 48 114 40 132 46 184 34",
    khanh: "M20 14C22 34 20 52 16 68M54 16C40 32 28 40 22 42 36 46 48 58 62 62M66 48C76 34 84 38 80 50S98 48 104 40 118 52 130 42 150 50 186 40",
    mai: "M12 62C16 34 22 18 28 20S36 48 40 48 52 16 58 18 60 50 66 56C76 40 84 36 86 46S98 54 106 42 124 50 180 44M40 70L160 62",
    oanh: "M42 20C18 16 10 44 24 56S58 50 54 32 40 18 48 24C64 44 74 34 80 40S92 54 100 42 116 52 126 40 146 50 182 36",
    nhan: "M16 60L22 20 46 58 54 16M62 50C70 34 80 38 76 48S92 52 98 40 112 50 122 42 134 50 178 38M20 70C70 64 120 64 160 68",
    an: "M14 62C28 40 36 18 42 16S48 44 54 60M22 46C40 42 56 42 70 40 82 38 84 52 94 48S108 36 116 46 136 44 176 32",
    son: "M50 20C30 10 16 26 32 36S52 56 34 62 12 54 20 50M58 48C68 34 78 38 74 50S92 48 100 40 112 52 180 40",
};
