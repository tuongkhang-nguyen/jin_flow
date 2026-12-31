// Nghỉ việc và bàn giao: mọi việc đang giữ phải có người nhận trước khi xác nhận.
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import { useSketch } from "./context";
import { codeOf, draftOf, me, replaceType, typeOf, typesFor, type Request, type Step } from "./data";
import { askText, phaseOf, type Delegation } from "./delegations";
import { spends } from "./flow";
import { handOver } from "./handovers";
import { record } from "./journal";
import {
    chief,
    everyone,
    leadsOf,
    person,
    roster,
    setHead,
    standIns,
    today,
    under,
} from "./people";
import { PickPerson } from "./picker";
import { isOwner } from "./status";
import { useRequests } from "./store";
import { blockOf, groupsFor, suggest, switchTo } from "./stuck";
import { later, PickHeir, vacancy, vacancyText } from "./titles";
import { publishType, swapPerson, usesOfPerson } from "./typebook";
import { selfBlock } from "./people";

const nowAt = ({ steps }: Request) => steps.findIndex(({ state }) => state === "now");

export function Revoke({
    id,
    onClose,
    onDone,
}: {
    id: string;
    onClose: () => void;
    onDone: () => void;
}) {
    const { amount, clock, delegations, changeDelegations, patch } = useSketch();
    const { all } = useRequests();
    const { name, manager, title } = person(id);
    /** Người nhận chung, rồi những chỗ chọn riêng. */
    const [everyTo, setEveryTo] = useState("");
    const [own, setOwn] = useState<Record<string, string>>({});
    const pick = (key: string) => own[key] ?? everyTo;
    const set = (key: string, value: string) =>
        setOwn((last) => ({ ...last, [key]: value }));
    const active = roster(amount).filter((one) => !one.off && one.id !== id);

    const running = all.filter(({ status }) => status === "waiting" || status === "working");
    const holding = running.filter((one) => one.steps[nowAt(one)]?.who === id);
    const coming = running.filter((one) =>
        one.steps.some(({ who, state, act }) => who === id && state === "next" && act !== "tell"),
    );
    /** Đơn của chính quản trị thì quản trị không chọn người, theo cấp trên hoặc người dự phòng. */
    const mine = holding.filter((one) => isOwner(one, me));
    const given = holding.filter((one) => !mine.includes(one));
    const auto = (request: Request, at = nowAt(request)) => {
        const { up, backup } = suggest(request);
        return [...backup, ...up, ...(manager ? [manager] : [])].find(
            (one) => one !== id && !blockOf(request, one, at),
        );
    };
    const to = pick("don");
    const blocked = given.filter((one) => to && blockOf(one, to));
    const orderTo = (request: Request) =>
        blocked.includes(request) ? (own[`don-${request.no}`] ?? "") : to;

    const leads = leadsOf(id);
    /** Chức vụ sắp trống. Không lấy theo người nhận chung, vì người nhận phải bỏ chức vụ cũ. */
    const empties = vacancy(title, id, typesFor(amount)).stuck;
    const heir = own.chuc ?? "";
    const team = everyone().filter((one) => one.manager === id && !one.off);
    const uses = usesOfPerson(typesFor(amount), id);
    const live = (deal: Delegation) => phaseOf(deal) !== "over";
    const helps = delegations.filter((deal) => deal.to === id && live(deal));
    const asks = delegations.filter((deal) => deal.from === id && live(deal));
    const helpBlock = (deal: Delegation, one: string) =>
        one === deal.from
            ? "là người đang nhờ"
            : standIns.includes(one)
              ? undefined
              : "chưa được cho phép duyệt thay";
    const helpTo = (deal: Delegation) => {
        const chosen = pick(`uy-${deal.id}`);
        return chosen && chosen !== later && helpBlock(deal, chosen) ? "" : chosen;
    };
    const typeTo = pick("loai");
    /** Quản trị không tự nhận chức trưởng phòng, kể cả qua Giao tất cả cho. */
    const leadTo = (dept: string) => {
        const chosen = pick(`phong-${dept}`);
        return chosen === me ? "" : chosen;
    };
    /** Đổi người trong đường duyệt của đơn chi tiền thì phải có người thứ hai xác nhận. */
    const asking = uses.filter(
        ({ type }) => type.state === "live" && spends(type.flow),
    );

    const left = [
        given.length > 0 && given.some((one) => !orderTo(one)),
        empties && !heir,
        ...leads.map((dept) => !leadTo(dept)),
        team.length > 0 && !pick("nhom"),
        uses.length > 0 && !typeTo,
        ...helps.map((deal) => !helpTo(deal)),
    ].filter(Boolean).length;

    function confirm() {
        /** Ai nhận việc gì, để ghi nhật ký và báo cho người nhận. */
        const given: [to: string, what: string][] = [];
        const give = (one: string | undefined, what: string) =>
            one && one !== later && given.push([one, what]);
        if (empties && heir !== later) {
            person(heir).title = title;
            give(heir, `chức vụ ${title}`);
        }
        const orders = holding.map((one) =>
            mine.includes(one) ? auto(one) : orderTo(one),
        );
        for (const one of new Set(orders))
            give(one, `${orders.filter((other) => other === one).length} đơn đang chờ`);
        for (const dept of leads) give(leadTo(dept), `trưởng phòng ${dept}`);
        if (team.length) give(pick("nhom"), `quản lý ${team.length} người`);
        if (uses.length) give(typeTo, `thay tên trong ${uses.length} loại đơn`);
        for (const deal of helps)
            give(helpTo(deal), `duyệt thay ${person(deal.from).name}`);
        for (const request of [...new Set([...holding, ...coming])]) {
            const chosen = mine.includes(request) ? auto(request) : orderTo(request);
            // Các bước chưa tới lượt: cùng người nhận, vướng điều cấm thì theo cấp trên.
            const steps = request.steps.map((step, at): Step => {
                if (step.who !== id || step.state !== "next") return step;
                const next =
                    chosen && !blockOf(request, chosen, at)
                        ? chosen
                        : to && !blockOf(request, to, at)
                          ? to
                          : auto(request, at);
                return {
                    ...step,
                    who: next ?? "?",
                    moved: next
                        ? `Quản trị chuyển từ ${name} sang ${person(next).name}`
                        : `${name} đã nghỉ`,
                };
            });
            const next = { ...request, steps };
            patch(
                request.no,
                !holding.includes(request)
                    ? { steps }
                    : chosen
                      ? switchTo(next, chosen, `${name} đã nghỉ việc`, clock)
                      : {
                            steps: steps.map((step) =>
                                step.state === "now" ? { ...step, who: "?" } : step,
                            ),
                            due: { text: "Không đặt hạn", level: "none" },
                        },
            );
        }
        for (const dept of leads) setHead(dept, leadTo(dept));
        const boss = pick("nhom");
        if (team.length) {
            // Người nhận vốn ở dưới người nghỉ thì lên thay, tránh thành vòng.
            if (under(boss, id) || boss === id) person(boss).manager = manager;
            for (const one of team) if (one.id !== boss) one.manager = boss;
            if (chief.id === id) chief.id = boss;
        }
        if (typeTo && typeTo !== later)
            for (const { type } of uses) {
                const draft = type.draft && swapPerson(type.draft, id, typeTo);
                const next = swapPerson(type.asked?.draft ?? draftOf(type), id, typeTo);
                if (type.state === "draft" && !type.asked) replaceType(type.id, next);
                else {
                    const { waiting } = publishType(type.id, next, [
                        ...(type.asked?.notes ?? []),
                        `Thay ${name} bằng ${person(typeTo).name}, vì đã nghỉ việc`,
                    ]);
                    if (draft || !waiting) replaceType(type.id, { draft });
                }
            }
        for (const deal of helps) {
            const next = helpTo(deal);
            changeDelegations([deal.id], next === later ? { stopped: true } : { to: next });
        }
        if (asks.length) changeDelegations(asks.map((deal) => deal.id), { stopped: true });
        const at = standIns.indexOf(id);
        if (at >= 0) standIns.splice(at, 1);
        record("MEMBER_REVOKED", name, {
            changes: [
                { label: "Trạng thái", from: "Đang làm việc", to: "Đã nghỉ việc" },
                ...given.map(([one, what]) => ({
                    label: what[0]!.toUpperCase() + what.slice(1),
                    from: name,
                    to: person(one).name,
                })),
            ],
        });
        handOver(id, given);
        Object.assign(person(id), { off: today, locked: undefined, roles: [] });
        onDone();
    }

    const section = (title: string, children: ReactNode) => (
        <section className="grid gap-2 border-t border-border pt-3">
            <h3 className="font-semibold">{title}</h3>
            {children}
        </section>
    );
    return (
        <Dialog
            sheet
            shown
            onDismiss={onClose}
            title={`${name} nghỉ việc`}
            description="Chọn người nhận từng việc. Bàn giao xong thì người này không đăng nhập được nữa, đơn cũ giữ nguyên tên và chữ ký."
            actions={(close) => (
                <>
                    <p role="status" className="w-full text-sm text-ink-secondary">
                        {left
                            ? `Còn ${left} việc chưa có người nhận.`
                            : "Mọi việc đã có người nhận."}
                    </p>
                    <Button variant="outline" onClick={close}>
                        Thôi
                    </Button>
                    <Button variant="destructive" disabled={left > 0} onClick={confirm}>
                        Bàn giao và khóa tài khoản
                    </Button>
                </>
            )}
        >
            <div className="grid gap-4 text-sm">
                <PickPerson
                    label="Giao tất cả cho"
                    value={everyTo}
                    onChange={setEveryTo}
                    from={active}
                    groups={[
                        { title: "Cấp trên", ids: manager ? [manager] : [] },
                        {
                            title: "Người trong nhóm",
                            ids: team.slice(0, 5).map((one) => one.id),
                        },
                    ]}
                    clear="Bỏ chọn"
                />
                <p className="-mt-2 text-ink-secondary">
                    Hoặc chọn riêng từng việc ở dưới.
                </p>
                {section(
                    `Đang giữ ${holding.length} đơn`,
                    holding.length + coming.length > 0 ? (
                        <>
                            {given.length > 0 && (
                                <PickPerson
                                    label={`Người nhận ${given.length} đơn`}
                                    value={to}
                                    onChange={(value) => set("don", value)}
                                    from={active}
                                    groups={groupsFor(given)}
                                    blocked={(one) => {
                                        const why = given.map((request) => blockOf(request, one));
                                        return why.every(Boolean) ? why[0] : undefined;
                                    }}
                                />
                            )}
                            {blocked.map((request) => (
                                <div
                                    key={request.no}
                                    className="grid gap-2 rounded-control bg-warning-soft p-2"
                                >
                                    <p>
                                        <b>{codeOf(request)}</b>, {typeOf(request.type).name}:{" "}
                                        {person(to).name} {blockOf(request, to)}. Chọn người khác
                                        cho đơn này.
                                    </p>
                                    <PickPerson
                                        label={`Người nhận ${codeOf(request)}`}
                                        value={own[`don-${request.no}`] ?? ""}
                                        onChange={(value) => set(`don-${request.no}`, value)}
                                        from={active}
                                        groups={groupsFor([request])}
                                        blocked={(one) => blockOf(request, one)}
                                    />
                                </div>
                            ))}
                            {mine.map((request) => {
                                const next = auto(request);
                                return (
                                    <p key={request.no}>
                                        <b>{codeOf(request)}</b> là đơn của bạn nên bạn không chọn
                                        người.{" "}
                                        {next
                                            ? `Đơn tự chuyển cho ${person(next).name}.`
                                            : "Đơn chờ quản trị khác chọn người."}
                                    </p>
                                );
                            })}
                            {coming.length > 0 && (
                                <p className="text-ink-secondary">
                                    {coming.length} đơn sắp tới lượt {name} cũng chuyển cho người
                                    nhận, đơn nào vướng thì theo người dự phòng hoặc cấp trên.
                                </p>
                            )}
                        </>
                    ) : (
                        <p className="text-ink-secondary">Không có đơn nào phải chuyển.</p>
                    ),
                )}
                {section(
                    `Đang giữ chức vụ ${title}`,
                    empties ? (
                        <PickHeir
                            id={id}
                            title={title}
                            value={heir}
                            onChange={(value) => set("chuc", value)}
                            from={active}
                            list={typesFor(amount)}
                        />
                    ) : (
                        <p className="text-ink-secondary">
                            {vacancyText(title, id, typesFor(amount))}
                        </p>
                    ),
                )}
                {leads.length > 0 &&
                    section(
                        "Đang là trưởng phòng",
                        leads.map((dept) => (
                            <PickPerson
                                key={dept}
                                label={`Trưởng phòng ${dept}`}
                                value={leadTo(dept)}
                                onChange={(value) => set(`phong-${dept}`, value)}
                                from={active}
                                blocked={selfBlock}
                                groups={[
                                    {
                                        title: "Cùng phòng",
                                        ids: active
                                            .filter((one) => one.dept === dept)
                                            .slice(0, 6)
                                            .map((one) => one.id),
                                    },
                                    { title: "Cấp trên", ids: manager ? [manager] : [] },
                                ]}
                            />
                        )),
                    )}
                {team.length > 0 &&
                    section(
                        `Đang quản lý ${team.length} người`,
                        <PickPerson
                            label="Quản lý mới"
                            value={pick("nhom")}
                            onChange={(value) => set("nhom", value)}
                            from={active}
                            groups={[
                                { title: "Cấp trên", ids: manager ? [manager] : [] },
                                {
                                    title: "Người trong nhóm, lên thay",
                                    ids: team.slice(0, 6).map((one) => one.id),
                                },
                            ]}
                        />,
                    )}
                {uses.length > 0 &&
                    section(
                        `Có tên trong ${uses.length} loại đơn`,
                        <>
                            <ul className="list-disc ps-5">
                                {uses.map(({ type, notes }) => (
                                    <li key={type.id}>
                                        <b>{type.name}</b>: {notes.join(", ")}
                                    </li>
                                ))}
                            </ul>
                            {asking.length > 0 && typeTo !== later && (
                                <p className="rounded-control bg-info-soft px-3 py-2 text-info">
                                    {asking.map(({ type }) => type.name).join(", ")}: đơn
                                    chi tiền, nên đổi người phải chờ Kế toán trưởng hoặc
                                    Giám đốc xác nhận.
                                </p>
                            )}
                            {typeTo !== later && (
                                <PickPerson
                                    label="Người thay trong loại đơn"
                                    value={typeTo}
                                    onChange={(value) => set("loai", value)}
                                    from={active}
                                    groups={[
                                        {
                                            title: "Cùng phòng",
                                            ids: active
                                                .filter((one) => one.dept === person(id).dept)
                                                .slice(0, 6)
                                                .map((one) => one.id),
                                        },
                                    ]}
                                />
                            )}
                            <Checkbox
                                label="Để sau, các loại đơn này được đánh dấu cần xem lại"
                                checked={typeTo === later}
                                onChange={(event) => set("loai", event.target.checked ? later : "")}
                            />
                        </>,
                    )}
                {helps.length + asks.length > 0 &&
                    section(
                        "Duyệt thay",
                        <>
                            {helps.map((deal) => {
                                const chosen = helpTo(deal);
                                return (
                                    <div key={deal.id} className="grid gap-1">
                                        <p>
                                            Đang duyệt thay <b>{person(deal.from).name}</b>,{" "}
                                            {deal.start} đến {deal.end}. {askText(deal)}.
                                        </p>
                                        {chosen !== later && (
                                            <PickPerson
                                                label={`Người duyệt thay ${person(deal.from).name}`}
                                                value={chosen}
                                                onChange={(value) => set(`uy-${deal.id}`, value)}
                                                from={active}
                                                groups={[{ title: "Được cho phép duyệt thay", ids: standIns.filter((one) => one !== id) }]}
                                                blocked={(one) => helpBlock(deal, one)}
                                            />
                                        )}
                                        <Checkbox
                                            label="Không cần ai duyệt thay nữa"
                                            checked={chosen === later}
                                            onChange={(event) =>
                                                set(`uy-${deal.id}`, event.target.checked ? later : "")
                                            }
                                        />
                                    </div>
                                );
                            })}
                            {asks.map((deal) => (
                                <p key={deal.id}>
                                    Đang nhờ {person(deal.to).name} duyệt thay: tự dừng.
                                </p>
                            ))}
                        </>,
                    )}
            </div>
        </Dialog>
    );
}
