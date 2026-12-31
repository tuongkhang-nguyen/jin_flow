// Các bước của một lần chạy thử, viết như tuyến duyệt của một đơn.
import type { Step } from "./data";
import { nodeName, type Run } from "./flow";

export function stepsOf(
    result: Run,
    sender: string,
    filedBy?: string,
): Step[] {
    return [
        {
            who: sender,
            what: "Gửi đơn",
            state: "next",
            when: "khi bấm Gửi đơn",
            filedBy,
        },
        ...result.stops
            .filter(({ skipped }) => !skipped)
            .flatMap(({ node, people, why, problem, instead, moved }) =>
                // Một người là đủ thì chỉ có một chữ ký.
                (people.length
                    ? people.slice(0, node.mode === "any" ? 1 : undefined)
                    : ["?"]
                ).map((who) => ({
                    who,
                    node: node.id,
                    instead: instead[who],
                    what: nodeName(node),
                    state: "next" as const,
                    check: node.check || undefined,
                    confirms:
                        node.who.kind === "sender"
                            ? node.goods
                                ? ("goods" as const)
                                : (true as const)
                            : undefined,
                    when: problem ?? why,
                    moved: moved[who],
                    act:
                        node.act === "work" || node.act === "tell"
                            ? node.act
                            : undefined,
                })),
            ),
    ];
}
