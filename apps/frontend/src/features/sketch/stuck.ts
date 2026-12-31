// Gỡ đơn kẹt: đơn đang chờ ai, chờ bao lâu, vì sao kẹt, và ai nhận thay được.
// Không trả ra nội dung đơn: số tiền, câu trả lời, ý kiến, tệp, lý do.
import { advance } from "./act";
import { useSketch } from "./context";
import {
    codeOf,
    formOf,
    isWork,
    me,
    person,
    sheetOf,
    typeOf,
    type Request,
    type Step,
} from "./data";
import { standing } from "./delegations";
import {
    everyNode,
    fixedOf,
    isCheck,
    nodeName,
    run,
    type FlowNode,
} from "./flow";
import { record, refound } from "./journal";
import { headOf, isAccountant, staff, under } from "./people";
import { amountOf, overBudget } from "./sheet";
import { isOwed, isOwner, nowOf, paperOf, timeOf, toConfirm } from "./status";
import { stepsOf } from "./steps";
import { useOthers, useRequests } from "./store";
import type { Result } from "./table";

export type Op = {
    request: Request;
    /** Kẹt, chờ người gửi, chờ duyệt hay chờ làm. */
    kind: "stuck" | "sender" | "approve" | "work";
    /** Người đang giữ. Dấu hỏi là chưa có ai. */
    holder: string;
    step: string;
    /** Số giờ từ lúc đơn tới bước này. Đổi người không làm lại từ đầu. */
    hours: number;
};
export const mostAtOnce = 50;


/** Số giờ kể từ một mốc như "duyệt 09:05 25/12". */
const hoursOfClock = (text: string) => {
    const [hour = 0, minute = 0, day = 1, month = 1] = (
        /(\d{1,2}):(\d{2}) (\d{1,2})\/(\d{1,2})/.exec(text)?.slice(1) ?? []
    ).map(Number);
    return Date.UTC(2026, month - 1, day, hour, minute) / 3_600_000;
};
function waited({ sent, resent, steps, paper }: Request, clock: string) {
    const last = [
        resent ?? sent,
        ...steps
            .filter(({ state }) => state !== "now" && state !== "next")
            .map(({ when }) => when),
        paper?.when ?? "",
        ...(paper?.notes ?? []).map(({ when }) => when),
    ].sort((a, b) => timeOf(b) - timeOf(a))[0]!;
    return Math.max(0, hoursOfClock(clock) - hoursOfClock(last));
}
export const waitText = (hours: number) =>
    hours >= 24
        ? `${Math.floor(hours / 24)} ngày`
        : hours >= 1
          ? `${Math.floor(hours)} giờ`
          : "Vừa tới";
/** Để xếp theo hạn: kẹt trước, rồi quá hạn lâu nhất, rồi gần tới hạn nhất. */
export function urgency({ kind, request: { due }, hours }: Op) {
    if (kind === "stuck") return -100_000 - hours;
    const [, count = "0", unit] = /(\d+) (ngày|giờ)/.exec(due.text) ?? [];
    const left = Number(count) * (unit === "ngày" ? 24 : 1);
    if (due.level === "none" || kind === "sender") return 100_000 - hours;
    return due.level === "late" ? -left : left;
}
export const isPending = (request: Request) =>
    ["waiting", "working", "returned"].includes(request.status) ||
    isOwed(request);

export function opOf(request: Request, clock: string): Op {
    const hours = waited(request, clock);
    if (isOwed(request) || request.status === "returned")
        return {
            request,
            kind: "sender",
            holder: request.by,
            step:
                request.status === "returned"
                    ? "Sửa và gửi lại"
                    : paperOf(request) === "redo"
                      ? "Gắn lại bản đã ký"
                      : "Gắn bản đã ký",
            hours,
        };
    const now = nowOf(request);
    if (toConfirm(request))
        return { request, kind: "sender", holder: request.by, step: now!.what, hours };
    return {
        request,
        kind:
            !now || now.who === "?" || person(now.who).locked
                ? "stuck"
                : isWork(now)
                  ? "work"
                  : "approve",
        holder: now?.who ?? "?",
        step: now?.what ?? "",
        hours,
    };
}

/* ---------- Ai nhận được bước đang chờ ---------- */

const nodeOf = (request: Request, step?: Step): FlowNode | undefined =>
    step &&
    everyNode(formOf(request).flow).find(
        (node) =>
            node.act !== "fork" &&
            (step.node ? node.id === step.node : nodeName(node) === step.what),
    );
/** Đơn chi tiền: không ai giữ hai việc. */
const isStrict = (request: Request) =>
    everyNode(formOf(request).flow).some(
        ({ act, always, pays }) => pays || (act === "approve" && always),
    );
/** Vì sao người này không nhận được bước. Trống là nhận được. */
export function blockOf(
    request: Request,
    id: string,
    at = request.steps.findIndex(({ state }) => state === "now"),
): string | undefined {
    const { by, filedBy, steps } = request;
    const step = steps[at];
    if (person(id).off) return "đã nghỉ việc";
    if (person(id).locked) return "đang tạm khóa tài khoản";
    if (id === by) return "là người gửi";
    if (id === filedBy) return "là người nộp hộ";
    if (id === step?.who) return "đang giữ bước này";
    const other = steps.find(
        (one, index) =>
            index > 0 &&
            index !== at &&
            one.who === id &&
            one.act !== "tell" &&
            (one.state === "done" || isStrict(request)),
    );
    if (other)
        return other.state === "done"
            ? `đã ${isWork(other) ? "làm" : "duyệt"} bước khác`
            : `sẽ giữ bước “${other.what}” của đơn này`;
    if (id === me) return "là chính quản trị";
    const node = nodeOf(request, step);
    if (node && isCheck(node) && !isAccountant(id)) {
        const checker = fixedOf(node.who);
        if (!checker || !under(checker, id))
            return "không phải kế toán, mà bước này phải có kế toán kiểm tra";
    }
}
const chain = (id: string) => {
    const list: string[] = [];
    for (let at = person(id).manager; at; at = person(at).manager) list.push(at);
    return list;
};
/** Gợi ý theo thứ tự nên chọn. */
export function suggest(request: Request) {
    const now = nowOf(request);
    const node = nodeOf(request, now);
    const holder = now && now.who !== "?" ? now.who : undefined;
    const title = holder ? person(holder).title : node?.who.title;
    const here = (ids: string[]) =>
        ids.filter((id) => id !== holder && !person(id).off);
    const up = here(chain(holder ?? request.by));
    const backup = here(node?.backup ? [node.backup] : []).filter(
        (id) => !up.includes(id),
    );
    const peers = staff()
        .filter((one) =>
            node && isCheck(node)
                ? isAccountant(one.id)
                : title && title !== "Nhân viên" && one.title === title,
        )
        .map(({ id }) => id);
    return {
        up,
        backup,
        same: here(peers)
            .filter((id) => !up.includes(id) && !backup.includes(id))
            .slice(0, 6),
    };
}
export const groupsFor = (requests: Request[]) => {
    const found = requests.map(suggest);
    const join = (key: "up" | "backup" | "same") => [
        ...new Set(found.flatMap((one) => one[key])),
    ];
    return [
        { title: "Cấp trên", ids: join("up") },
        { title: "Người dự phòng của bước", ids: join("backup") },
        { title: "Cùng chức vụ", ids: join("same") },
    ];
};

/** Đưa bước đang chờ sang người khác. Lúc đơn tới bước giữ nguyên. */
export function switchTo(
    request: Request,
    to: string,
    why: string,
    clock: string,
): Partial<Request> {
    const from = nowOf(request)!.who;
    return {
        steps: request.steps
            // Người mới đã đứng ở một bước duyệt sau thì không hỏi lại lần nữa.
            .filter(
                (one) =>
                    !(one.state === "next" && one.who === to && !isWork(one)),
            )
            .map((one) =>
                one.state === "now"
                    ? {
                          ...one,
                          who: to,
                          when: "hạn 17:30 30/12",
                          instead: undefined,
                          stuck: undefined,
                          moved:
                              from === "?"
                                  ? `Quản trị chọn ${person(to).name}`
                                  : `Quản trị đổi từ ${person(from).name} sang ${person(to).name}`,
                          switched: [
                              ...(one.switched ?? []),
                              { from, to, why, when: clock, by: me },
                          ],
                      }
                    : one,
            ),
        due:
            from === "?" ? { text: "Còn 2 ngày", level: "ok" } : request.due,
    };
}
/** Quản trị không được thấy số tiền, kể cả trong lý do chuyển người. */
export const cleaned = (text: string) =>
    /\d[\d.,]*\s*(đồng|triệu|tỷ)/.test(text)
        ? "Người được nhờ không nhận đơn này nên chuyển người khác"
        : text;

/* ---------- Vì sao kẹt ---------- */

export type Cause = {
    key: string;
    text: string;
    /** Sửa ở trang Thành viên: người, hoặc phòng ban. */
    person?: string;
    dept?: string;
    /** Đã có người phù hợp, chỉ cần tìm lại. */
    ready?: boolean;
};
const rowTitle = (request: Request) =>
    `${codeOf(request)} · ${typeOf(request.type).name}`;

export function useOps() {
    const { delegations, patch, nudged, nudge, clock } = useSketch();
    const { all } = useRequests();
    const others = useOthers();

    function again(request: Request) {
        const form = formOf(request);
        const { typed } = sheetOf(request);
        return run(
            form.flow,
            {
                sender: request.by,
                filedBy: request.filedBy,
                amount: amountOf(form.fields, typed),
                choices: typed,
                over: overBudget(form.fields, typed, others(request, true)),
                stand: standing(delegations, form.name),
                top: form.top,
            },
            form.fields,
        );
    }
    /** Những bước đơn này không cần tới. Không nói vì sao, vì có thể lộ số tiền. */
    const unneeded = (request: Request) =>
        request.change
            ? []
            : again(request)
                  .stops.filter(({ off }) => off)
                  .map(({ node }) => nodeName(node))
                  .filter(
                      (name) => !request.steps.some(({ what }) => what === name),
                  );

    /** Tuyến duyệt tính lại từ bước đang chờ, theo phòng ban và quản lý hiện tại. */
    function found(request: Request): {
        ok: boolean;
        text: string;
        change?: Partial<Request>;
    } {
        const { steps, by, filedBy, change } = request;
        const at = steps.findIndex(({ state }) => state === "now");
        const now = steps[at];
        if (change || !now)
            return {
                ok: false,
                text: "Đơn này đi theo người đã duyệt đơn gốc, hãy đổi người duyệt",
            };

        const same = (one: Step, step: Step) =>
            one.node && step.node ? one.node === step.node : one.what === step.what;
        const result = again(request);
        const known = result.stops.some(({ node }) =>
            now.node ? node.id === now.node : nodeName(node) === now.what,
        );
        const pool = stepsOf(result, by, filedBy).slice(1);
        for (const done of steps.slice(1, at)) {
            const index = pool.findIndex((one) => same(one, done));
            if (index >= 0) pool.splice(index, 1);
        }

        const rest = steps.slice(at).flatMap((step) => {
            const index = pool.findIndex((one) => same(one, step));
            return index < 0 ? [] : pool.splice(index, 1);
        });
        const first = rest.findIndex(({ act }) => act !== "tell");
        const next = rest[first];
        if (!known)
            return {
                ok: false,
                text: "Không tìm thấy bước này trong loại đơn, hãy đổi người duyệt",
            };
        if (!next)
            return {
                ok: true,
                text: "Không cần ai duyệt thêm, đơn đã xong",
                change: {
                    status: "approved",
                    due: { text: "Không đặt hạn", level: "none" },
                    steps: [
                        ...steps.slice(0, at),
                        ...rest.map(
                            (one): Step => ({
                                ...one,
                                state: "done",
                                when: `đã báo ${clock}`,
                            }),
                        ),
                    ],
                },
            };
        if (next.who === "?") return { ok: false, text: causeOf(request).text };
        const name = person(next.who).name;
        if (next.who === now.who)
            return { ok: true, text: `Vẫn là ${name}, không cần đổi` };
        const why = blockOf(request, next.who, at);
        // Chính sơ đồ duyệt chọn quản trị thì vẫn hợp lệ.
        if (why && next.who !== me)
            return {
                ok: false,
                text: `Người phù hợp là ${name}, nhưng ${name} ${why}. Hãy đổi người duyệt`,
            };
        return {
            ok: true,
            text: same(next, now)
                ? `Đã chuyển cho ${name}`
                : `Bước “${now.what}” không cần nữa, đã chuyển cho ${name}`,
            change: {
                status: isWork(next) ? "working" : "waiting",
                due:
                    now.who === "?"
                        ? { text: "Còn 2 ngày", level: "ok" }
                        : request.due,
                steps: [
                    ...steps.slice(0, at),
                    ...rest.map(
                        (one, index): Step =>
                            index === first
                                ? {
                                      ...one,
                                      state: "now",
                                      when: "hạn 17:30 30/12",
                                      switched: [
                                          ...(now.switched ?? []),
                                          {
                                              from: now.who,
                                              to: next.who,
                                              why: refound,
                                              when: clock,
                                              by: me,
                                          },
                                      ],
                                  }
                                : index < first
                                  ? { ...one, state: "done", when: `đã báo ${clock}` }
                                  : one,
                    ),
                ],
            },
        };
    }

    function causeOf(request: Request): Cause {
        const now = nowOf(request);
        if (now && person(now.who).locked)
            return {
                key: now.who,
                person: now.who,
                ready: true,
                text: `${person(now.who).name} đang tạm khóa tài khoản`,
            };
        const stop = again(request).stops.find(({ node }) =>
            now?.node ? node.id === now.node : nodeName(node) === now?.what,
        );
        if (!stop || request.change)
            return {
                key: `khac${request.no}`,
                text: "Không còn người giữ bước này",
            };
        const { by } = request;
        const sender = person(by);
        if (stop.skipped || (!stop.problem && stop.people.length)) {
            const who = stop.skipped ? undefined : stop.people[0];
            return {
                key: "san-sang",
                ready: true,
                text: who
                    ? `Đã có người phù hợp là ${person(who).name}`
                    : "Bước này không cần nữa",
            };
        }
        for (const who of [stop.node.who, ...stop.node.others]) {
            const dept = who.kind === "head" ? sender.dept : who.dept;
            if (who.kind === "manager" && !sender.manager)
                return {
                    key: by,
                    person: by,
                    text: `${sender.name} chưa có ${sender.dept ? "quản lý" : "phòng ban và quản lý"}`,
                };
            if (who.kind === "head" && !sender.dept)
                return {
                    key: by,
                    person: by,
                    text: `${sender.name} chưa có phòng ban`,
                };
            if (
                ["head", "headOf", "group"].includes(who.kind) &&
                dept &&
                (!headOf(dept) || person(headOf(dept)!).off)
            )
                return {
                    key: dept,
                    dept,
                    text: `Phòng ${dept} chưa có trưởng phòng`,
                };
            if (who.kind === "position" && !fixedOf(who))
                return {
                    key: who.title,
                    text: `Không còn ai giữ chức vụ ${who.title}`,
                };
            if (who.kind === "person" && person(who.id)?.off)
                return {
                    key: who.id,
                    text: `${person(who.id).name} đã nghỉ việc`,
                };
        }
        return {
            key: `khac${request.no}`,
            text: cleaned(
                (stop.problem ?? "Chưa tìm được người phù hợp").replace(
                    /\. Quản trị sẽ chọn người$/,
                    "",
                ),
            ),
        };
    }

    /** Làm lần lượt từng đơn. Đơn vừa có người duyệt xong thì để nguyên và báo lại. */
    const each = (
        requests: Request[],
        act: (request: Request) => {
            ok: boolean;
            text: string;
            change?: Partial<Request>;
        },
    ): Result[] =>
        requests.map((request) => {
            const row = { key: String(request.no), title: rowTitle(request) };
            if (request.raced) {
                const { who } = nowOf(request)!;
                patch(request.no, {
                    ...advance(request, request.raced),
                    raced: undefined,
                });
                return {
                    ...row,
                    ok: false,
                    text: `${person(who).name} vừa duyệt lúc ${request.raced.split(" ")[0]}, đơn đã sang bước sau`,
                };
            }
            const { change, ...said } = act(request);
            if (change) patch(request.no, change);
            return { ...row, ...said };
        });
    /** Vì sao không được đổi người ở đơn này. */
    const fixed = (request: Request) =>
        isOwner(request, me)
            ? "Đơn của bạn, nhờ quản trị khác xử lý"
            : opOf(request, clock).kind === "sender"
              ? "Đang chờ người gửi, không có người duyệt để đổi"
              : undefined;
    const guard = (
        request: Request,
        act: () => { ok: boolean; text: string; change?: Partial<Request> },
    ) => {
        const why = fixed(request);
        return why ? { ok: false, text: why } : act();
    };

    const pending = all.filter(isPending).map((one) => opOf(one, clock));
    return {
        pending,
        done: all.filter((one) => !isPending(one)),
        fixed,
        causeOf,
        unneeded,
        change: (requests: Request[], to: string, why: string) =>
            each(requests, (request) =>
                guard(request, () => {
                    const no = blockOf(request, to);
                    return no
                        ? { ok: false, text: `${person(to).name} ${no}` }
                        : {
                              ok: true,
                              text: `Đã chuyển cho ${person(to).name}`,
                              change: switchTo(request, to, why, clock),
                          };
                }),
            ),
        refind: (requests: Request[]) =>
            each(requests, (request) => guard(request, () => found(request))),
        nudge: (requests: Request[]) => {
            const results = each(requests, (request) => {
                const { kind, holder } = opOf(request, clock);
                if (nudged[request.no])
                    return {
                        ok: false,
                        text: `Đã nhắc lúc ${nudged[request.no]}, mỗi ngày một lần`,
                    };
                if (kind === "stuck")
                    return {
                        ok: false,
                        text: "Chưa có ai để nhắc, hãy đổi người duyệt",
                    };
                return holder === me
                    ? { ok: false, text: "Đơn đang chờ chính bạn" }
                    : { ok: true, text: `Đã nhắc ${person(holder).name}` };
            });
            nudge(results.filter(({ ok }) => ok).map(({ key }) => Number(key)));
            for (const request of requests)
                if (results.some(({ ok, key }) => ok && key === String(request.no)))
                    record("REQUEST_REMINDED", codeOf(request));
            return results;
        },
    };
}
export type Ops = ReturnType<typeof useOps>;
/** Số đơn một người đang giữ để duyệt hoặc để làm. */
export const heldBy = (pending: Op[], id: string) =>
    pending.filter(({ holder, kind }) => holder === id && kind !== "sender");
