import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { useResource } from "../session/session";
import { pickerCopy } from "./copy";

export type Person = { id: string; name: string };
type Colleague = {
    membershipId: string;
    displayName: string;
    department: string | null;
};

/** Tìm và chọn một thành viên. Kết quả chỉ có tên và phòng ban. */
export function ColleaguePicker({
    workspaceId,
    label,
    value,
    onChange,
    error,
    required,
    exclude,
}: {
    workspaceId: string;
    label: string;
    value?: Person;
    onChange: (person?: Person) => void;
    error?: string;
    required?: boolean;
    exclude?: string;
}) {
    const [text, setText] = useState("");
    const [query, setQuery] = useState("");
    useEffect(() => {
        const timer = setTimeout(() => setQuery(text.trim()), 250);
        return () => clearTimeout(timer);
    }, [text]);
    const searching = !value && query.length >= 2;
    const found = useResource<Colleague[]>(
        searching
            ? `/api/workspaces/${workspaceId}/colleagues?query=${encodeURIComponent(query)}`
            : null,
    );
    const people = found.data?.filter((item) => item.membershipId !== exclude);

    return (
        <div className="grid gap-2">
            <Field
                label={label}
                hint={value ? undefined : pickerCopy.hint}
                error={error ?? found.error}
                required={required}
                optional={!required}
            >
                {(attributes) =>
                    value ? (
                        <div className="flex gap-2">
                            <Input
                                {...attributes}
                                readOnly
                                value={value.name}
                            />
                            <Button
                                variant="outline"
                                className="shrink-0"
                                aria-label={`${pickerCopy.clear} ${value.name}`}
                                onClick={() => {
                                    setText("");
                                    setQuery("");
                                    onChange(undefined);
                                }}
                            >
                                {pickerCopy.clear}
                            </Button>
                        </div>
                    ) : (
                        <Input
                            {...attributes}
                            autoComplete="off"
                            maxLength={100}
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            onKeyDown={(event) => {
                                // Enter khi đang tìm không được gửi cả form.
                                if (event.key === "Enter")
                                    event.preventDefault();
                            }}
                        />
                    )
                }
            </Field>
            <div role="status">
                {searching && people?.length === 0 && (
                    <p className="text-sm text-ink-secondary">
                        {pickerCopy.empty}
                    </p>
                )}
            </div>
            {searching && people && people.length > 0 && (
                <ul
                    aria-label={pickerCopy.results(label)}
                    className="max-h-56 divide-y divide-border overflow-y-auto rounded-control border border-border"
                >
                    {people.map((item) => (
                        <li key={item.membershipId}>
                            <button
                                type="button"
                                className="min-h-11 w-full px-3 py-2 text-start text-sm hover:bg-surface-muted"
                                onClick={() =>
                                    onChange({
                                        id: item.membershipId,
                                        name: item.displayName,
                                    })
                                }
                            >
                                <span className="block font-semibold">
                                    {item.displayName}
                                </span>
                                {item.department && (
                                    <span className="block text-ink-secondary">
                                        {item.department}
                                    </span>
                                )}
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
