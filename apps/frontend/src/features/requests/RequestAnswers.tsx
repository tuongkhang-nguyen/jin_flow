import { DetailList } from "@/components/ui/display";
import { copy } from "./copy";
import { asked, formatAnswer, type Answers, type FormField } from "./forms";
import { AnswerTable } from "./TableField";

/** Nội dung một đơn đã gửi: trang chi tiết đơn và góc nhìn Người duyệt khi soạn loại đơn. */
export function RequestAnswers({
    requester,
    details = [],
    fields = [],
    answers,
    viewers = [],
}: {
    requester: string;
    /** Thông tin riêng của loại đơn có sẵn, ví dụ kỳ nghỉ. */
    details?: { label: string; value: string }[];
    fields?: FormField[];
    answers: Answers;
    viewers?: string[];
}) {
    const shown = asked(fields, answers);
    const tables = shown.filter(
        ({ id, kind }) => kind === "TABLE" && answers[id],
    );
    return (
        <>
            <DetailList
                items={[
                    { label: copy.requester, value: requester },
                    ...details,
                    ...shown
                        .filter((field) => !tables.includes(field))
                        .map((field) => ({
                            label: field.label,
                            value: (
                                <span className="whitespace-pre-line">
                                    {formatAnswer(field, answers[field.id])}
                                </span>
                            ),
                        })),
                    ...(viewers.length
                        ? [{ label: copy.viewers, value: viewers.join(", ") }]
                        : []),
                ]}
            />
            {tables.map((field) => (
                <AnswerTable
                    key={field.id}
                    field={field}
                    value={answers[field.id]}
                />
            ))}
        </>
    );
}
