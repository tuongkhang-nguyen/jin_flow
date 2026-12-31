import { useRef, useState } from "react";
import { Section } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/display";
import { Alert } from "@/components/ui/feedback";
import { isOk } from "@/lib/api";
import { ColleaguePicker, type Person } from "../organization/ColleaguePicker";
import { apiMessage } from "../session/copy";
import { useSession, type Workspace } from "../session/session";
import { typeCopy as copy } from "./formCopy";
import { FormFields } from "./FormFields";
import {
    asked,
    draftAnswers,
    parseField,
    stops,
    untouched,
    type FormDefinition,
    type Typed,
} from "./forms";
import { RouteTimeline, type PlannedStep } from "./RouteTimeline";
import { problems, toDefinition, type TypeDraft } from "./typeDraft";
import type { Known } from "./flowDraft";

/** Giữ ở trang soạn, để chuyển tab rồi quay lại không mất. */
export type SimulationState = {
    person?: Person;
    typed: Typed;
    outcome?: Outcome;
};

type Outcome = {
    draft: TypeDraft;
    failures?: string[];
    result?: { definition: FormDefinition; steps: PlannedStep[]; name: string };
};

/** Điền thử form và xem đơn của một nhân viên sẽ đi qua ai. Chạy được trên bản chưa lưu. */
export function Simulation({
    workspace,
    draft,
    known,
    state: { person, typed, outcome },
    onState,
}: {
    workspace: Workspace;
    draft: TypeDraft;
    known: Known;
    state: SimulationState;
    onState: (
        change: (current: SimulationState) => Partial<SimulationState>,
    ) => void;
}) {
    const { call } = useSession();
    const [missing, setMissing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string | undefined>>(
        {},
    );
    const setOutcome = (next?: Outcome) => onState(() => ({ outcome: next }));
    const [working, setWorking] = useState(false);
    const latest = useRef(0);
    const { fields } = toDefinition(draft);
    const named = asked(fields, typed)
        .filter(({ label }) => label)
        .map((field) => ({
            ...field,
            columns: field.columns?.filter(({ label }) => label),
        }));

    function edited() {
        latest.current++;
        setOutcome(undefined);
        setWorking(false);
    }

    async function run() {
        setMissing(!person);
        // Ô để trống thì được, vì có thể chỉ muốn thử một phần.
        const found: typeof errors = {};
        for (const field of named)
            if (!untouched(field, typed)) {
                const { error, at } = parseField(field, typed);
                found[field.id] = error;
                if (at) found[at] = error;
            }
        setErrors(found);
        if (!person || Object.values(found).some(Boolean)) return;
        const failures = problems(draft, known);
        if (failures.length) {
            setOutcome({ draft, failures });
            return;
        }
        const attempt = ++latest.current;
        const definition = toDefinition(draft);
        setWorking(true);
        const result = await call(
            "POST",
            `/api/workspaces/${workspace.id}/form-types/simulation`,
            {
                body: {
                    memberId: person.id,
                    definition,
                    data: draftAnswers(named, typed),
                },
            },
        );
        if (attempt !== latest.current) return;
        setWorking(false);
        setOutcome(
            isOk(result)
                ? {
                      draft,
                      result: {
                          definition,
                          steps: result.body as PlannedStep[],
                          name: person.name,
                      },
                  }
                : { draft, failures: [apiMessage(result)] },
        );
    }

    return (
        <Section title={copy.simulate}>
            <p className="text-sm text-ink-secondary">{copy.simulateHelp}</p>
            <Card className="grid lg:grid-cols-2">
                <div className="grid content-start gap-5 p-4 sm:p-6">
                    <ColleaguePicker
                        workspaceId={workspace.id}
                        label={copy.simulateFor}
                        value={person}
                        required
                        error={missing ? copy.simulateNoPerson : undefined}
                        onChange={(next) => {
                            onState(() => ({ person: next }));
                            setMissing(false);
                            edited();
                        }}
                    />
                    <FormFields
                        fields={named}
                        typed={typed}
                        errors={errors}
                        onChange={(key, value) => {
                            onState((current) => ({
                                typed: { ...current.typed, [key]: value },
                            }));
                            setErrors({});
                            edited();
                        }}
                    />
                    <Button
                        variant="outline"
                        className="justify-self-start"
                        loading={working}
                        onClick={() => void run()}
                    >
                        {copy.simulateRun}
                    </Button>
                </div>
                <div
                    role="status"
                    className="grid content-start gap-4 border-t border-border p-4 empty:hidden sm:p-6 lg:border-s lg:border-t-0"
                >
                    {outcome && outcome.draft !== draft ? (
                        <p className="text-sm text-ink-secondary">
                            {copy.simulateStale}
                        </p>
                    ) : (
                        outcome && <Result outcome={outcome} />
                    )}
                </div>
            </Card>
        </Section>
    );
}

function Result({ outcome: { failures, result } }: { outcome: Outcome }) {
    if (!result)
        return (
            <Alert tone="error" title={copy.failed}>
                <ul className="grid gap-1">
                    {failures?.map((text) => (
                        <li key={text}>{text}</li>
                    ))}
                </ul>
            </Alert>
        );
    const planned = stops(result.definition.steps);
    const steps = result.steps
        .map((step, index) => ({ ...step, ...planned[index] }))
        .filter(({ applies }) => applies !== false);
    const missing = steps.some(({ ready }) => !ready);
    const open = steps.some(({ applies }) => applies === null);
    return (
        <>
            <h3 className="text-sm font-semibold">{copy.simulateResult}</h3>
            <RouteTimeline
                definition={result.definition}
                steps={result.steps}
                start={copy.simulateStart(result.name)}
                sent
            />
            <Alert
                tone={missing ? "warning" : open ? "info" : "success"}
                title={
                    missing
                        ? copy.simulateBlocked
                        : open
                          ? copy.simulateUnclear
                          : copy.simulatePassed
                }
            >
                {missing
                    ? copy.simulateMissing
                    : open
                      ? copy.simulateOpen
                      : copy.simulateReady(
                            steps.filter(({ step }) => !step?.informs).length,
                        )}
            </Alert>
        </>
    );
}
