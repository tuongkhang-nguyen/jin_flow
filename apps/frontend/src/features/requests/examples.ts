import { formatDate, todayIso } from "@/lib/date";
import { builderCopy as copy } from "./builderCopy";
import {
    asked,
    draftAnswers,
    endKey,
    parseField,
    type Answers,
    type FormField,
    type Typed,
} from "./forms";

function example(field: FormField, row = 0): Typed {
    const { id, kind, options, columns } = field;
    const today = formatDate(todayIso());
    switch (kind) {
        case "DATE":
            return { [id]: today };
        case "PERIOD":
            return { [id]: today, [endKey(id)]: today };
        case "NUMBER":
            return { [id]: String(row + 2) };
        case "MONEY":
            return { [id]: row ? "500.000" : "1.500.000" };
        case "CHOICE":
            return { [id]: options?.[0]?.id ?? "" };
        case "TABLE":
            return {
                [id]: JSON.stringify(
                    [0, 1].map((at) =>
                        Object.assign(
                            {},
                            ...(columns ?? [])
                                .filter(({ factors }) => !factors)
                                .map((column) => example(column, at)),
                        ),
                    ),
                ),
            };
        default:
            return { [id]: copy.example };
    }
}

/** Những gì đã điền thử, phần còn thiếu hoặc chưa hợp lệ được thay bằng ví dụ. */
export function exampleAnswers(fields: FormField[], trial: Typed): Answers {
    const filled = (field: FormField): Typed =>
        parseField(field, trial).value
            ? {
                  [field.id]: trial[field.id] ?? "",
                  [endKey(field.id)]: trial[endKey(field.id)] ?? "",
              }
            : example(field);
    const typed: Typed = Object.assign({}, ...fields.map(filled));
    return draftAnswers(asked(fields, typed), typed);
}
