// Sổ loại đơn: lưu nháp, phát hành, so hai bản, và tìm loại đơn cần xem lại. Tải lại trang là về ban đầu.
import {
    behalfNames,
    closed,
    holdersOf,
    leadsOf,
    me,
    person,
    staff,
    standIns,
    today,
} from "./people";
import {
    draftOf,
    findType,
    newCode,
    replaceType,
    types,
    type Asked,
    type RequestType,
} from "./data";
import {
    everyNode,
    isCheck,
    nodeName,
    nodeWho,
    spends,
    whenText,
    type FlowNode,
    type Rule,
    type Who,
} from "./flow";
import { record } from "./journal";
import { nameOf, type SheetField } from "./sheet";
import { signings } from "./signing";
import { stepName, type Draft } from "../type-trial/trial";

/* ---------- Khác nhau giữa hai bản, viết bằng lời ---------- */

const order = (flow: FlowNode[], { id, act }: FlowNode) =>
    act === "approve"
        ? `Bước ${
              everyNode(flow)
                  .filter((one) => one.act === "approve")
                  .findIndex((one) => one.id === id) + 1
          }`
        : `Việc “${nodeName(everyNode(flow).find((one) => one.id === id)!)}”`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const lower = (text: string) => text[0]!.toLowerCase() + text.slice(1);

function fieldNotes(old: SheetField[], next: SheetField[]) {
    const kind = (field: SheetField) =>
        field.kind === "HEADING" ? "phần" : "ô";
    return [
        ...next.flatMap((field) => {
            const was = old.find(({ id }) => id === field.id);
            const name = nameOf(field) || "chưa đặt tên";
            if (!was) return `Thêm ${kind(field)} ${name}`;
            if (was.label !== field.label)
                return `Đổi tên ${kind(field)} ${nameOf(was)} thành ${name}`;
            if (was.required !== field.required)
                return `Ô ${name} ${field.required ? "thành bắt buộc" : "không còn bắt buộc"}`;
            return same(was, field) ? [] : `Sửa ô ${name}`;
        }),
        ...old
            .filter((field) => !next.some(({ id }) => id === field.id))
            .map((field) => `Bỏ ${kind(field)} ${nameOf(field)}`),
    ];
}
function flowNotes(was: Draft, now: Draft) {
    const [before, after] = [everyNode(was.flow), everyNode(now.flow)].map(
        (list) => list.filter(({ act }) => act !== "fork"),
    ) as [FlowNode[], FlowNode[]];
    const notes = [
        ...after.flatMap((node) => {
            const old = before.find(({ id }) => id === node.id);
            const at = order(now.flow, node);
            if (!old)
                return node.act === "approve"
                    ? `Thêm ${lower(at)}: ${nodeWho(node)}`
                    : `Thêm ${lower(at)}`;
            const whens = [
                whenText(old.when, was.fields),
                whenText(node.when, now.fields),
            ] as const;
            const found = [
                nodeWho(old) !== nodeWho(node) &&
                    `${at} đổi từ ${nodeWho(old)} sang ${nodeWho(node)}`,
                whens[0] !== whens[1] &&
                    `${at} đổi điều kiện từ “${whens[0]}” thành “${whens[1]}”`,
                old.days !== node.days &&
                    `${at} đổi thời hạn từ ${old.days || "không đặt"} thành ${node.days || "không đặt"} ngày`,
                old.backup !== node.backup &&
                    `${at} đổi người dự phòng thành ${node.backup ? person(node.backup).name : "chưa có"}`,
            ].filter((one) => one !== false);
            return found.length || same(old, node) ? found : `${at}: sửa cài đặt`;
        }),
        ...before
            .filter((node) => !after.some(({ id }) => id === node.id))
            .map((node) => `Bỏ ${lower(order(was.flow, node))}: ${nodeWho(node)}`),
    ];
    return notes.length || same(was.flow, now.flow)
        ? notes
        : ["Sửa thứ tự hoặc cách rẽ nhánh"];
}
export function notesOf(was: Draft, now: Draft) {
    const who = (list?: string[]) => list?.join(", ") ?? "mọi người";
    const notes = [
        ...(was.name !== now.name ? [`Đổi tên thành ${now.name}`] : []),
        ...fieldNotes(was.fields, now.fields),
        ...flowNotes(was, now),
        ...(was.formal.signing !== now.formal.signing
            ? [
                  `Cách ký đổi từ ${signings[was.formal.signing].label} sang ${signings[now.formal.signing].label}`,
              ]
            : same(was.formal, now.formal)
              ? []
              : ["Sửa phần đầu giấy hoặc câu cam kết"]),
        ...(same(was.audience, now.audience)
            ? []
            : [`Người được gửi đổi thành ${who(now.audience)}`]),
        ...(same(was.behalf, now.behalf)
            ? []
            : [`Nộp hộ đổi thành: ${behalfNames[now.behalf.mode]}`]),
        ...(was.top !== now.top ? ["Đổi cách xử lý khi không có cấp trên"] : []),
        ...(was.description !== now.description ||
        was.icon !== now.icon ||
        was.color !== now.color ||
        was.category !== now.category
            ? ["Sửa mô tả, nhóm hoặc biểu tượng"]
            : []),
    ];
    return notes.length ? notes : ["Không đổi nội dung"];
}

/* ---------- Lưu nháp và phát hành ---------- */

let count = 10;
/** Tạo một loại đơn mới ở dạng nháp. */
export function addType(draft: Draft) {
    const id = `rieng${count++}`;
    types.push({
        ...draft,
        id,
        code: newCode(draft.name),
        state: "draft",
        versions: [],
    });
    record("REQUEST_TYPE_CREATED", draft.name);
    return id;
}
/** Lưu phần đang soạn. Bản nhân viên đang dùng không đổi. */
export function keepDraft(id: string | undefined, draft: Draft) {
    const type = id ? findType(id) : undefined;
    if (!type) return addType(draft);
    if (type.state === "draft") replaceType(type.id, draft);
    else replaceType(type.id, { draft });
    return type.id;
}
/** Hai chức vụ được xác nhận đường duyệt của đơn chi tiền. */
const confirmers = ["Kế toán trưởng", "Giám đốc"];
/** Những người xác nhận được, trừ chính người gửi yêu cầu. */
export const confirmersFor = (by: string) =>
    confirmers
        .flatMap(holdersOf)
        .filter(({ id, locked }) => id !== by && !locked);
/** Tôi xác nhận được bản này. */
export const canConfirm = ({ by }: Asked) =>
    confirmersFor(by).some(({ id }) => id === me);
/** Những bản đang chờ tôi xác nhận. */
export const askedOfMe = () =>
    types.filter(({ asked }) => asked && canConfirm(asked));
/** Đổi ai duyệt, ai chi tiền hoặc cách ký của đơn chi tiền thì phải có người thứ hai xác nhận. */
export function needsConfirm(id: string | undefined, draft: Draft) {
    const type = id ? findType(id) : undefined;
    const fresh = !type?.versions.length;
    if (!spends(draft.flow) && (fresh || !spends(type.flow))) return false;
    return (
        fresh ||
        !same(
            [type.flow, type.top, type.formal.signing, type.formal.signed],
            [draft.flow, draft.top, draft.formal.signing, draft.formal.signed],
        )
    );
}
const notesFor = (type: RequestType, draft: Draft) =>
    type.versions.length ? notesOf(draftOf(type), draft) : ["Bản đầu tiên"];
const lines = (notes: string[]) =>
    notes.map((label) => ({ label, from: "", to: "" }));
/**
 * Phát hành một bản. Đường duyệt của đơn chi tiền thì chỉ gửi đi chờ xác nhận,
 * bản đang dùng giữ nguyên. waiting: đang chờ, chưa áp dụng.
 */
export function publishType(
    id: string | undefined,
    draft: Draft,
    notes?: string[],
): { id: string; waiting: boolean } {
    const at = id && findType(id) ? id : addType(draft);
    const type = findType(at)!;
    const told = notes ?? notesFor(type, draft);
    if (!needsConfirm(at, draft)) {
        apply(type, draft, told, me);
        record("REQUEST_TYPE_PUBLISHED", draft.name, { changes: lines(told) });
        return { id: at, waiting: false };
    }
    record("REQUEST_TYPE_ASKED", draft.name, { changes: lines(told) });
    replaceType(at, {
        ...(type.state === "draft" ? draft : { draft }),
        asked: { by: me, when: "08:30 28/12", notes: told, draft },
        refused: undefined,
    });
    return { id: at, waiting: true };
}
/** Kế toán trưởng hoặc Giám đốc đồng ý: bản mới có hiệu lực từ lúc này. */
export function confirmType(id: string) {
    const type = findType(id)!;
    const { by, notes, draft } = type.asked!;
    // Phần sửa tiếp trong lúc chờ thì giữ lại.
    const more = type.draft === draft ? undefined : type.draft;
    apply(type, draft, notes, by, me);
    if (more) replaceType(id, { draft: more });
    record("REQUEST_TYPE_CONFIRMED", draft.name, {
        changes: lines(notes),
        why: `Theo yêu cầu của ${person(by).name}`,
    });
}
export function refuseType(id: string, why: string) {
    record("REQUEST_TYPE_REFUSED", findType(id)!.asked!.draft.name, { why });
    replaceType(id, {
        asked: undefined,
        refused: { by: me, why, when: "08:30 28/12" },
    });
}
/** Người gửi yêu cầu lấy lại để sửa tiếp. */
export function takeBack(id: string) {
    replaceType(id, { asked: undefined });
}
function apply(
    type: RequestType,
    draft: Draft,
    told: string[],
    by: string,
    second?: string,
) {
    const { id: at, versions, name, aliases = [] } = type;
    replaceType(at, {
        ...draft,
        state: "live",
        draft: undefined,
        asked: undefined,
        refused: undefined,
        aliases:
            versions.length && name !== draft.name
                ? [...aliases, name]
                : aliases,
        versions: [
            {
                no: versions.length + 1,
                when: today,
                by,
                second,
                notes: told,
                draft,
            },
            ...versions,
        ],
    });
}
/** Trạng thái viết trong danh sách. */
export type TypeStatus = "live" | "draft" | "changed" | "asked" | "stopped";
export const typeStatus = ({ state, draft, asked }: RequestType): TypeStatus =>
    asked ? "asked" : state === "live" && draft ? "changed" : state;

/* ---------- Loại đơn nào nhắc tới một người, một phòng ban ---------- */

type Use = { type: RequestType; notes: string[] };
const whosOf = ({ who, others }: FlowNode): Who[] => [who, ...others];
const rulesIn = ({ when, branches }: FlowNode): Rule[] => [
    ...(when ? [when] : []),
    ...branches,
];
const inUse = (list: RequestType[]) =>
    list.filter(({ state }) => state !== "stopped");
/** Chỗ một người được ghi đích danh trong một loại đơn. */
export function personIn({ flow, top, behalf }: Draft, id: string) {
    return [
        ...everyNode(flow).flatMap((node) => [
            ...(whosOf(node).some(
                (who) =>
                    (who.kind === "person" && who.id === id) ||
                    (who.kind === "pick" && who.ids.includes(id)),
            )
                ? [stepName(flow, node)]
                : []),
            ...(node.backup === id
                ? [`người dự phòng của “${nodeName(node)}”`]
                : []),
        ]),
        ...(top === id ? ["người duyệt khi không có cấp trên"] : []),
        ...(behalf.mode === "chosen" && behalf.ids.includes(id)
            ? ["danh sách được nộp hộ"]
            : []),
    ];
}
export const usesOfPerson = (list: RequestType[], id: string): Use[] =>
    inUse(list).flatMap((type) => {
        const notes = personIn(type, id);
        return notes.length ? [{ type, notes }] : [];
    });
function deptIn({ flow, audience }: Draft, dept: string) {
    return [
        ...everyNode(flow)
            .filter(
                (node) =>
                    whosOf(node).some(
                        (who) =>
                            ["headOf", "group"].includes(who.kind) &&
                            who.dept === dept,
                    ) ||
                    rulesIn(node).some(
                        ({ by, depts }) => by === "dept" && depts.includes(dept),
                    ),
            )
            .map((node) => stepName(flow, node)),
        ...(audience?.includes(dept) ? ["danh sách được gửi đơn"] : []),
    ];
}
export const usesOfDept = (list: RequestType[], dept: string): Use[] =>
    inUse(list).flatMap((type) => {
        const notes = deptIn(type, dept);
        return notes.length ? [{ type, notes }] : [];
    });

/**
 * Người có việc duyệt: quản lý ai đó, trưởng phòng, có tên hoặc chức vụ trong một bước duyệt,
 * hoặc được phép duyệt thay. Chỉ những người này cần nhờ duyệt thay khi vắng mặt.
 */
export const approves = (id: string) =>
    standIns.includes(id) ||
    leadsOf(id).length > 0 ||
    staff().some(({ manager }) => manager === id) ||
    types.some(
        ({ state, flow, top }) =>
            state === "live" &&
            (top === id ||
                everyNode(flow).some(
                    (node) =>
                        node.act === "approve" &&
                        whosOf(node).some(
                            (who) =>
                                (who.kind === "person" && who.id === id) ||
                                (who.kind === "pick" && who.ids.includes(id)) ||
                                (who.kind === "position" &&
                                    person(id).title === who.title),
                        ),
                )),
    );

/** Loại đơn đang dùng giao việc cho một chức vụ. money: có bước kế toán kiểm tra trong đó. */
export const usesOfTitle = (list: RequestType[], title: string) =>
    inUse(list).flatMap((type) => {
        const nodes = everyNode(type.flow).filter((node) =>
            whosOf(node).some(
                (who) => who.kind === "position" && who.title === title,
            ),
        );
        return nodes.length
            ? [
                  {
                      type,
                      notes: nodes.map((node) => stepName(type.flow, node)),
                      money: nodes.some(isCheck),
                  },
              ]
            : [];
    });
/** Đổi tên một chức vụ ở mọi chỗ trong loại đơn. */
export const retitleIn = (draft: Draft, from: string, to: string): Draft => ({
    ...draft,
    flow: mapWho(draft.flow, (who) =>
        who.title === from ? { ...who, title: to } : who,
    ),
});

const mapWho = (flow: FlowNode[], change: (who: Who) => Who): FlowNode[] =>
    flow.map((node) => ({
        ...node,
        who: change(node.who),
        others: node.others.map(change),
        branches: node.branches.map((branch) => ({
            ...branch,
            steps: mapWho(branch.steps, change),
        })),
    }));
/** Thay một người ở mọi chỗ trong loại đơn. */
export function swapPerson(draft: Draft, from: string, to: string): Draft {
    const swap = (ids: string[]) => [
        ...new Set(ids.map((id) => (id === from ? to : id))),
    ];
    const flow = mapWho(draft.flow, (who) => ({
        ...who,
        id: who.id === from ? to : who.id,
        ids: swap(who.ids),
    }));
    const backups = (list: FlowNode[]): FlowNode[] =>
        list.map((node) => {
            const backup = node.backup === from ? to : node.backup;
            return {
                ...node,
                // Không để người làm chính cũng là người dự phòng.
                backup:
                    node.who.kind === "person" && node.who.id === backup
                        ? ""
                        : backup,
                branches: node.branches.map((branch) => ({
                    ...branch,
                    steps: backups(branch.steps),
                })),
            };
        });
    return {
        ...draft,
        flow: backups(flow),
        top: draft.top === from ? to : draft.top,
        behalf: { ...draft.behalf, ids: swap(draft.behalf.ids) },
    };
}
/** Đổi tên một phòng ban ở mọi chỗ trong loại đơn. */
export function renameIn(draft: Draft, from: string, to: string): Draft {
    const swap = (names: string[]) =>
        names.map((name) => (name === from ? to : name));
    const rules = (list: FlowNode[]): FlowNode[] =>
        list.map((node) => ({
            ...node,
            when: node.when && { ...node.when, depts: swap(node.when.depts) },
            branches: node.branches.map((branch) => ({
                ...branch,
                depts: swap(branch.depts),
                steps: rules(branch.steps),
            })),
        }));
    return {
        ...draft,
        audience: draft.audience && swap(draft.audience),
        flow: rules(
            mapWho(draft.flow, (who) => ({
                ...who,
                dept: who.dept === from ? to : who.dept,
            })),
        ),
    };
}

/** Vì sao loại đơn cần xem lại. Trống là không có gì. */
export function reviewOf(type: RequestType) {
    if (type.state === "stopped") return [];
    const { flow } = type;
    return [
        ...everyNode(flow).flatMap((node) => {
            const at = stepName(flow, node);
            const found = whosOf(node).flatMap((who) => {
                const ids = who.kind === "person" ? [who.id] : who.ids;
                const gone = ids.filter((id) => id && person(id).off);
                if (gone.length)
                    return gone.map(
                        (id) =>
                            `${at} đang chỉ định ${person(id).name}, người đã nghỉ việc`,
                    );
                if (who.kind === "position" && who.title && !holdersOf(who.title).length)
                    return `${at} giao cho chức vụ ${who.title}, hiện không có ai giữ`;
                return who.dept && closed.includes(who.dept)
                    ? `${at} giao cho phòng ${who.dept} đã ngừng dùng`
                    : [];
            });
            return [
                ...found,
                ...(node.backup && person(node.backup).off
                    ? [
                          `Người dự phòng của “${nodeName(node)}” là ${person(node.backup).name}, đã nghỉ việc`,
                      ]
                    : []),
            ];
        }),
        ...(type.audience ?? [])
            .filter((dept) => closed.includes(dept))
            .map((dept) => `Đang cho phòng ${dept} gửi, mà phòng này đã ngừng dùng`),
    ];
}
