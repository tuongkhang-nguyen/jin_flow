// Cách ký và phần chính thống của tờ đơn: Quốc hiệu, Kính gửi, cam kết, ô ký.
import {
    BadgeCheck,
    KeyRound,
    PenLine,
    Printer,
    type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useSketch } from "./context";

import type { Step } from "./data";
import type { Color } from "./palette";
import { person } from "./people";

export type Signing = "stamp" | "image" | "paper" | "digital";
export type Formal = {
    /** Quốc hiệu, tiêu ngữ. */
    motto: boolean;
    greet: boolean;
    /** Trống thì lấy chức danh những người duyệt. */
    to: string;
    pledge: boolean;
    pledgeText: string;
    signing: Signing;
    /** Ký tay: bản đã ký phải có trước khi xử lý, hay gắn sau cũng được. */
    signed: "before" | "after";
};
export const signings: Record<
    Signing,
    {
        label: string;
        about: string;
        icon: LucideIcon;
        color: Color;
        /** Nút chính của người duyệt. */
        verb: string;
    }
> = {
    stamp: {
        label: "Dấu “Đã duyệt”",
        about: "Bấm duyệt là xong. Ô ký hiện ngày duyệt, chức danh và tên.",
        icon: BadgeCheck,
        color: "teal",
        verb: "Duyệt",
    },
    image: {
        label: "Hình chữ ký",
        about: "Bấm duyệt thì hình chữ ký của người đó hiện trong ô ký.",
        icon: PenLine,
        color: "indigo",
        verb: "Ký và duyệt",

    },
    paper: {
        label: "In ra ký tay",
        about: "Vẫn duyệt trên JinFlow, xong thì in ra để ký tay.",
        icon: Printer,
        color: "orange",
        verb: "Duyệt",

    },
    digital: {
        label: "Chữ ký số",
        about: "Ký bằng chứng thư số của từng người. Chưa dùng được ngay.",
        icon: KeyRound,
        color: "violet",
        verb: "Ký số và duyệt",

    },
};

const signingOf: Record<string, Signing> = {
    leave: "image",
    purchase: "image",
    payment: "paper",
    advance: "paper",
    settle: "image",
    contract: "digital",
};
export const formalOf = (type: string): Formal => ({
    motto: type === "leave",
    greet: true,
    to: "",
    pledge: true,
    pledgeText:
        "Tôi cam kết nội dung trên là đúng và chịu trách nhiệm về thông tin đã khai.",
    signing: signingOf[type] ?? "stamp",
    signed: "before",
});

/** Nơi nhận đơn: chức danh những người duyệt. Người được duyệt thay vẫn là nơi nhận. */
export const greeting = (signs: Step[]) =>
    [
        ...new Set(
            signs.slice(1).map(({ who, instead }) => {
                const { title, dept } = person(instead ?? who);
                return title.startsWith("Trưởng") && dept
                    ? `${title} ${dept}`
                    : title;
            }),
        ),
    ].join(", ");

export function SignatureImage({
    value,
    name,
    className,
}: {
    value: string;
    name: string;
    className?: string;
}) {
    const look = cn("h-16 w-40 max-w-full", className);
    return value.startsWith("data:") ? (
        <img
            src={value}
            alt={`Chữ ký của ${name}`}
            className={cn(look, "object-contain")}
        />
    ) : (
        <svg
            role="img"
            aria-label={`Chữ ký của ${name}`}
            viewBox="0 0 200 80"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={look}
        >
            <path d={value} />
        </svg>
    );
}

/** Ghi dưới tên người ký khi duyệt thay. */
export const standText = (id: string) =>
    `Duyệt thay ${person(id).name}, ${person(id).title}`;

/** Ngày viết theo kiểu văn bản hành chính, lấy từ chuỗi có dd/mm. */
export const dayOf = (text: string) => /(\d{1,2})\/(\d{1,2})/.exec(text) ?? [];
export const longDate = (text: string) => {
    const [, day, month] = dayOf(text);
    return `Ngày ${day} tháng ${month} năm 2026`;
};

/** Dấu trong ô ký khi không có hình chữ ký: chữ và màu. */
export const stampOf = (
    { state, filedBy }: Step,
    first: boolean | undefined,
    signing: Signing,
): [string, string] | undefined =>
    state === "returned"
        ? ["Trả lại", "text-warning"]
        : state === "rejected"
          ? ["Từ chối", "text-error"]
          : state === "done" && signing !== "paper" && !filedBy
            ? [first ? "Đã gửi" : "Đã duyệt", "text-success"]
            : undefined;

/**
 * Một ô ký, xếp như văn bản hành chính: ngày duyệt, chức danh, chữ ký, họ tên.
 * Ô đầu tiên là người đề nghị, ngày tạo đơn đã ghi ở đầu giấy. Giờ chính xác nằm ở Lịch sử.
 */
export function SignCell({
    step,
    first,
    tight,
    signing,
    signature,
}: {
    step: Step;
    first?: boolean;
    /** Năm ô một hàng, nên dòng ngày được xuống dòng. */
    tight?: boolean;
    signing: Signing;
    /** Hình chữ ký của người trong ô. */
    signature?: string;
}) {
    const { who, state, when, note, instead, filedBy } = step;
    const done = state === "done";
    const stamp = stampOf(step, first, signing);
    const { name } = person(who);
    return (
        <div className="flex h-full min-w-0 flex-col items-center p-1 text-center text-sm">
            {/* Ô người đề nghị chừa đúng một dòng để chức danh các ô thẳng hàng. */}
            <span
                aria-hidden={first}
                className={cn(
                    "text-xs italic",
                    tight
                        ? "text-balance @lg:min-h-[2lh]"
                        : "whitespace-nowrap",
                    first && "hidden @lg:block",
                )}
            >
                {first ? (
                    <>&nbsp;</>
                ) : done || stamp ? (
                    longDate(when)
                ) : (
                    "Ngày … tháng … năm …"
                )}
            </span>
            <span className="font-bold uppercase">
                {first ? "Người đề nghị" : person(who).title}
            </span>
            {signing === "paper" && (
                <span className="text-xs italic">(Ký, ghi rõ họ tên)</span>
            )}
            <span className="grid min-h-16 w-full flex-1 place-items-center py-1">
                {done && signing === "image" && signature && !filedBy ? (
                    <SignatureImage value={signature} name={name} />
                ) : stamp ? (
                    <span
                        className={cn(
                            "rounded-control border-2 border-current px-2 py-0.5 text-xs font-bold uppercase",
                            stamp[1],
                        )}
                    >
                        {stamp[0]}
                    </span>
                ) : (
                    signing === "digital" && (
                        <span className="rounded-control border border-dashed border-control px-2 py-1 text-xs text-ink-secondary">
                            Chờ ký số
                        </span>
                    )
                )}
            </span>
            <span className="font-semibold break-words">{name}</span>
            {instead && (
                <span className="text-xs">{standText(instead)}</span>
            )}
            {filedBy && (
                <span className="text-xs">
                    {person(filedBy).name} nộp hộ
                </span>
            )}
            {note && (
                <span className="mt-1 text-xs break-words italic">
                    “{note}”
                </span>
            )}
        </div>
    );
}

/** Hàng ô ký cuối tờ đơn. */
/** Đủ rộng thì mọi ô ký nằm trên một hàng. Hẹp hơn thì chia đều, không để một ô đứng riêng. */
const columnsOf: Record<number, string> = {
    1: "",
    2: "@lg:grid-cols-2",
    3: "@lg:grid-cols-3",
    4: "@lg:grid-cols-2 @[40rem]:grid-cols-4",
    5: "@lg:grid-cols-3 @[40rem]:grid-cols-5",
    6: "@lg:grid-cols-3",
};
export function Signatures({
    steps,
    signing,
}: {
    steps: Step[];
    signing: Signing;
}) {
    const { signatures } = useSketch();
    return (
        <section aria-label="Ô ký">
            <ol
                className={cn(
                    "grid grid-cols-1 gap-y-2",
                    columnsOf[steps.length] ??
                        "@lg:grid-cols-3 @2xl:grid-cols-4",
                )}
            >
                {steps.map((step, index) => (
                    <li key={index} className="min-w-0">
                        <SignCell
                            step={step}
                            first={!index}
                            tight={steps.length === 5}
                            signing={signing}
                            signature={signatures[step.who]}
                        />
                    </li>
                ))}
            </ol>
        </section>
    );
}
