import { Timeline } from "@/components/ui/timeline";
import { copy } from "./copy";
import { formCopy } from "./formCopy";
import {
    describeApprover,
    describeCondition,
    describeDeadline,
    stops,
    type Approver,
    type FormDefinition,
} from "./forms";

/** Một bước theo máy chủ. applies trống khi còn thiếu câu trả lời quyết định. */
export type PlannedStep = {
    applies: boolean | null;
    ready: boolean;
    approvers: {
        approver: string | null;
        position?: string | null;
        department?: string | null;
    }[];
};

const shown = 4;

/** Đơn sẽ đi qua ai. Bước chắc chắn không cần thì không hiện. */
export function RouteTimeline({
    definition,
    steps,
    start,
    sent = false,
}: {
    definition: FormDefinition;
    steps: PlannedStep[];
    start: string;
    sent?: boolean;
}) {
    const configured = stops(definition.steps);
    return (
        <Timeline
            label={copy.route}
            items={[
                { id: "you", title: start, state: sent ? "done" : "current" },
                ...steps.flatMap(({ applies, approvers }, index) => {
                    const found = configured[index];
                    if (applies === false || !found) return [];
                    const { step, branches } = found;
                    const people = (step.informs ?? [
                        step,
                        ...(step.others ?? []),
                    ]) as Approver[];
                    const roles = people
                        .map((place, at) =>
                            describeApprover(
                                place,
                                approvers[at]?.position,
                                approvers[at]?.department,
                            ),
                        )
                        .join(", ");
                    const inside =
                        branches.length > 0 && formCopy.branch(branches);
                    const id = String(index);
                    if (step.informs) {
                        const told = approvers.flatMap(
                            ({ approver }) => approver ?? [],
                        );
                        return {
                            id,
                            title: told.length
                                ? formCopy.informs(told.join(", "))
                                : formCopy.informsNobody,
                            meta: [
                                roles,
                                formCopy.viewOnly,
                                inside,
                                applies === null && formCopy.undecided,
                            ]
                                .filter(Boolean)
                                .join(" · "),
                            state: "upcoming" as const,
                        };
                    }
                    const group = step.kind === "GROUP";
                    const names = approvers.map(
                        ({ approver }) => approver ?? copy.noApprover,
                    );
                    const listed = names
                        .slice(0, shown)
                        .join(
                            formCopy.joiners[
                                group ? "ANY" : (step.mode ?? "ALL")
                            ],
                        );
                    return {
                        id,
                        title:
                            names.length > shown
                                ? formCopy.andOthers(
                                      listed,
                                      names.length - shown,
                                  )
                                : listed,
                        meta: [
                            step.name,
                            roles,
                            step.mode && formCopy.modes[step.mode],
                            step.condition &&
                                describeCondition(definition, step.condition),
                            step.deadline && describeDeadline(step.deadline),
                            inside,
                            applies === null &&
                                !step.condition &&
                                formCopy.undecided,
                        ]
                            .filter(Boolean)
                            .join(" · "),
                        state: "upcoming" as const,
                    };
                }),
            ]}
        />
    );
}
