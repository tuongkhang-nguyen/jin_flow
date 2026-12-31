// Màu và biểu tượng của bản phác thảo. Chưa thuộc Design System.
import type { CSSProperties } from "react";
import {
    AlarmClock,
    BadgePercent,
    Banknote,
    Bell,
    Building2,
    Calendar,
    CalendarRange,
    Car,
    FileText,
    Gauge,
    GitFork,
    GraduationCap,
    HandCoins,
    Hash,
    Heading,
    KeyRound,
    Laptop,
    Lightbulb,
    Link2,
    List,
    ListChecks,
    PackageCheck,
    Paperclip,
    PiggyBank,
    Plane,
    ReceiptText,
    Scale,
    Send,
    ServerCog,
    ShoppingCart,
    Signature,
    SpellCheck,
    Stamp,
    StickyNote,
    Store,
    Table,
    TextAlignStart,
    TreePalm,
    TriangleAlert,
    Truck,
    Type,
    UserCheck,
    UserPlus,
    UserRound,
    Wrench,
    type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { SheetKind } from "./sheet";

export type Color =
    "teal" | "violet" | "pink" | "sky" | "indigo" | "orange" | "slate";
export const colors: Record<
    Color,
    { name: string; strong: string; soft: string }
> = {
    teal: { name: "Xanh ngọc", strong: "#0F766E", soft: "#E6F7F4" },
    violet: { name: "Tím", strong: "#6D28D9", soft: "#F3EEFF" },
    pink: { name: "Hồng", strong: "#BE185D", soft: "#FDEEF5" },
    sky: { name: "Xanh da trời", strong: "#0369A1", soft: "#E7F5FD" },
    indigo: { name: "Chàm", strong: "#4338CA", soft: "#EDEEFF" },
    orange: { name: "Cam", strong: "#C2410C", soft: "#FFF1E8" },
    slate: { name: "Xám", strong: "#475569", soft: "#EEF2F6" },
};
export const paint = (color: Color): CSSProperties => ({
    color: colors[color].strong,
    backgroundColor: colors[color].soft,
});

export const groups: Record<string, Color> = {
    "Tài chính, kế toán": "teal",
    "Mua hàng": "violet",
    "Kinh doanh": "pink",
    "Hành chính": "sky",
    "Công nghệ thông tin": "indigo",
    "Nhân sự": "orange",
    "Sản xuất, vận hành": "slate",
    Khác: "slate",
};
export const groupColor = (category: string): Color =>
    groups[category] ?? "slate";

/** Mã trùng với mã mẫu loại đơn, phần sau là biểu tượng thêm để chọn. */
export const typeIcons: Record<string, LucideIcon> = {
    leave: TreePalm,
    payment: ReceiptText,
    advance: HandCoins,
    settle: Scale,
    budget: PiggyBank,
    purchase: ShoppingCart,
    supplier: Store,
    discount: BadgePercent,
    contract: Signature,
    supplies: Paperclip,
    stamp: Stamp,
    vehicle: Car,
    access: KeyRound,
    change: ServerCog,
    overtime: AlarmClock,
    trip: Plane,
    hiring: UserPlus,
    incident: TriangleAlert,
    process: Lightbulb,
    other: FileText,
    laptop: Laptop,
    truck: Truck,
    training: GraduationCap,
    repair: Wrench,
};

export const kindColors: Record<SheetKind, Color> = {
    TEXT: "slate",
    LONG_TEXT: "sky",
    DATE: "orange",
    PERIOD: "pink",
    CHOICE: "violet",
    MONEY: "teal",
    NUMBER: "indigo",
    TABLE: "sky",
    HEADING: "slate",
    NOTE: "slate",
    FILES: "orange",
    PERSON: "indigo",
    DEPARTMENT: "sky",
    MULTI: "violet",
    LINK: "pink",
    WORDS: "teal",
    AUTO: "teal",
};
export const kindIcons: Record<SheetKind, LucideIcon> = {
    TEXT: Type,
    LONG_TEXT: TextAlignStart,
    DATE: Calendar,
    PERIOD: CalendarRange,
    CHOICE: List,
    MONEY: Banknote,
    NUMBER: Hash,
    TABLE: Table,
    HEADING: Heading,
    NOTE: StickyNote,
    FILES: Paperclip,
    PERSON: UserRound,
    DEPARTMENT: Building2,
    MULTI: ListChecks,
    LINK: Link2,
    WORDS: SpellCheck,
    AUTO: Gauge,
};

export type Act = "send" | "approve" | "work" | "tell" | "fork";
export const acts: Record<Act, { icon: LucideIcon; color: Color }> = {
    send: { icon: Send, color: "sky" },
    approve: { icon: UserCheck, color: "indigo" },
    work: { icon: PackageCheck, color: "teal" },
    tell: { icon: Bell, color: "orange" },
    fork: { icon: GitFork, color: "violet" },
};

const sizes = {
    tiny: "size-5 rounded [&_svg]:size-3",
    small: "size-7 rounded-control [&_svg]:size-4",
    normal: "size-9 rounded-control [&_svg]:size-5",
    large: "size-12 rounded-panel [&_svg]:size-6",
};
/** Ô vuông màu nhạt chứa một biểu tượng màu đậm. Chữ bên cạnh mới nói ý nghĩa. */
export function Tile({
    icon: Icon,
    color,
    size = "normal",
    className,
}: {
    icon: LucideIcon;
    color: Color;
    size?: keyof typeof sizes;
    className?: string;
}) {
    return (
        <span
            aria-hidden
            style={paint(color)}
            className={cn(
                "grid shrink-0 place-items-center",
                sizes[size],
                className,
            )}
        >
            <Icon />
        </span>
    );
}

export const KindTile = ({
    kind,
    size = "small",
}: {
    kind: SheetKind;
    size?: keyof typeof sizes;
}) => <Tile icon={kindIcons[kind]} color={kindColors[kind]} size={size} />;

export const ActTile = ({
    act,
    size = "tiny",
}: {
    act: Act;
    size?: keyof typeof sizes;
}) => <Tile icon={acts[act].icon} color={acts[act].color} size={size} />;

/** Biểu tượng của một loại đơn. Không chọn màu riêng thì theo nhóm nghiệp vụ. */
export const TypeTile = ({
    icon,
    category,
    color,
    size,
}: {
    icon: string;
    category: string;
    color?: Color;
    size?: keyof typeof sizes;
}) => (
    <Tile
        icon={typeIcons[icon] ?? FileText}
        color={color ?? groupColor(category)}
        size={size}
    />
);
