import { useState } from "react";
import { Field, Select, Textarea } from "@/components/ui/form";
import { Dialog } from "@/components/ui/overlay";
import type { ApiResult } from "@/lib/api";
import { ColleaguePicker, type Person } from "../organization/ColleaguePicker";
import { SaveForm } from "../organization/SaveForm";
import { copy } from "./copy";

/** Một chỗ duyệt trong bước hiện tại. Không có tên khi chưa tìm được người. */
export type Place = {
    slot: number;
    approver: string | null;
    active: boolean;
    decided: boolean;
};
type Body = { slot: number; approverId: string; reason: string };

export function ReassignDialog({
    workspaceId,
    name,
    places,
    submit,
    onSaved,
}: {
    workspaceId: string;
    name: string;
    places: Place[];
    submit: (body: Body) => Promise<ApiResult>;
    onSaved: () => void;
}) {
    return (
        <Dialog
            trigger={copy.reassign}
            triggerLabel={`${copy.reassign}: ${name}`}
            triggerSize="small"
            title={copy.reassignTitle(name)}
            description={copy.reassignHelp}
        >
            {(close) => (
                <ReassignForm
                    workspaceId={workspaceId}
                    places={places.filter(({ decided }) => !decided)}
                    submit={submit}
                    onSaved={() => {
                        close();
                        onSaved();
                    }}
                />
            )}
        </Dialog>
    );
}

function ReassignForm({
    workspaceId,
    places,
    submit,
    onSaved,
}: {
    workspaceId: string;
    places: Place[];
    submit: (body: Body) => Promise<ApiResult>;
    onSaved: () => void;
}) {
    // Chỗ còn thiếu người là lý do thường gặp nhất để mở hộp thoại này.
    const [slot, setSlot] = useState(
        (places.find(({ active }) => !active) ?? places[0])?.slot ?? 0,
    );
    const [person, setPerson] = useState<Person>();
    const [reason, setReason] = useState("");
    const [checked, setChecked] = useState(false);
    return (
        <SaveForm
            submitLabel={copy.reassign}
            submit={() => {
                setChecked(true);
                return person && reason.trim()
                    ? submit({
                          slot,
                          approverId: person.id,
                          reason: reason.trim(),
                      })
                    : undefined;
            }}
            onSaved={onSaved}
        >
            {places.length > 1 && (
                <Field label={copy.place}>
                    {(props) => (
                        <Select
                            {...props}
                            value={slot}
                            onChange={(event) =>
                                setSlot(Number(event.target.value))
                            }
                        >
                            {places.map((place) => (
                                <option key={place.slot} value={place.slot}>
                                    {!place.approver
                                        ? copy.vacant
                                        : place.active
                                          ? place.approver
                                          : copy.revoked(place.approver)}
                                </option>
                            ))}
                        </Select>
                    )}
                </Field>
            )}
            <ColleaguePicker
                workspaceId={workspaceId}
                label={copy.newApprover}
                value={person}
                onChange={setPerson}
                required
                error={checked && !person ? copy.newApproverError : undefined}
            />
            <Field
                label={copy.reason}
                required
                hint={copy.reassignReasonHint}
                error={
                    checked && !reason.trim()
                        ? copy.reassignReasonError
                        : undefined
                }
            >
                {(props) => (
                    <Textarea
                        {...props}
                        maxLength={500}
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                    />
                )}
            </Field>
        </SaveForm>
    );
}
