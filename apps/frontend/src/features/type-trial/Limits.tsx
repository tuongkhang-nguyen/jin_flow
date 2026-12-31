// Giới hạn của ô ngày và ô số khi soạn loại đơn. Dùng cho cả ô trên đơn và cột của bảng.
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { rangeOf, type SheetField } from "../sketch/sheet";

export function Limits({
    field,
    fields,
    set,
}: {
    field: SheetField;
    /** Các ô cùng đơn, hoặc các cột cùng bảng. */
    fields: SheetField[];
    set: (change: Partial<SheetField>, tag?: string) => void;
}) {
    const { id, kind, days, late, after, positive, totalOf } = field;
    if (kind === "DATE" || kind === "PERIOD") {
        const others = fields.filter(
            (one) =>
                one.kind === "DATE" && one.id !== id && one.label.trim(),
        );
        return (
            <>
                <Field label="Được chọn ngày nào">
                    {(attributes) => (
                        <Select
                            {...attributes}
                            value={days ?? "any"}
                            onChange={(event) => {
                                const next = event.target.value;
                                set({
                                    days:
                                        next === "any"
                                            ? undefined
                                            : (next as SheetField["days"]),
                                    late: undefined,
                                });
                            }}
                        >
                            <option value="any">Bất kỳ</option>
                            <option value="future">Từ hôm nay trở đi</option>
                            <option value="past">Đến hôm nay</option>
                        </Select>
                    )}
                </Field>
                {kind === "DATE" && days === "future" && (
                    <Field
                        label="Nhận trễ tối đa (ngày)"
                        hint="Để trống là không nhận ngày đã qua. Có nhận thì người gửi phải ghi vì sao đăng ký trễ."
                    >
                        {(attributes) => (
                            <Input
                                {...attributes}
                                inputMode="numeric"
                                maxLength={2}
                                value={late ?? ""}
                                onChange={(event) =>
                                    set(
                                        {
                                            late:
                                                Number(
                                                    event.target.value.replace(
                                                        /\D/g,
                                                        "",
                                                    ),
                                                ) || undefined,
                                        },
                                        "late",
                                    )
                                }
                            />
                        )}
                    </Field>
                )}
                <Field
                    label="Không sớm hơn ô"
                    hint={
                        others.length
                            ? undefined
                            : "Cần thêm một ô Ngày khác trên đơn."
                    }
                >
                    {(attributes) => (
                        <Select
                            {...attributes}
                            disabled={!others.length}
                            value={after ?? ""}
                            onChange={(event) =>
                                set({ after: event.target.value || undefined })
                            }
                        >
                            <option value="">Không so với ô nào</option>
                            {others.map((one) => (
                                <option key={one.id} value={one.id}>
                                    {one.label}
                                </option>
                            ))}
                        </Select>
                    )}
                </Field>
            </>
        );
    }
    const total = kind === "TABLE" && totalOf;
    if (kind !== "NUMBER" && kind !== "MONEY" && !total) return null;
    const { least, most } = rangeOf(field);
    const crossed = least !== undefined && most !== undefined && least > most;
    return (
        <>
            {kind === "NUMBER" && (
                <div className="grid grid-cols-2 items-start gap-3">
                    {(
                        [
                            ["low", "Nhỏ nhất"],
                            ["high", "Lớn nhất"],
                        ] as const
                    ).map(([key, label]) => (
                        <Field
                            key={key}
                            label={label}
                            error={
                                crossed && key === "high"
                                    ? "Phải từ số nhỏ nhất trở lên."
                                    : undefined
                            }
                        >
                            {(attributes) => (
                                <Input
                                    {...attributes}
                                    inputMode="decimal"
                                    maxLength={12}
                                    placeholder="Không giới hạn"
                                    value={field[key] ?? ""}
                                    onChange={(event) =>
                                        set(
                                            {
                                                [key]:
                                                    event.target.value.replace(
                                                        /[^\d.,]/g,
                                                        "",
                                                    ) || undefined,
                                            },
                                            key,
                                        )
                                    }
                                />
                            )}
                        </Field>
                    ))}
                </div>
            )}
            <Checkbox
                label={
                    total ? "Tổng tiền phải lớn hơn 0" : "Phải lớn hơn 0"
                }
                checked={Boolean(positive)}
                onChange={(event) =>
                    set({ positive: event.target.checked || undefined })
                }
            />
        </>
    );
}
