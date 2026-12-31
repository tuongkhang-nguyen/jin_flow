import {
    Banknote,
    Calendar,
    CalendarRange,
    Hash,
    List,
    Table,
    TextAlignStart,
    Type,
    type LucideIcon,
} from "lucide-react";
import type { FieldKind } from "./forms";

export const kindIcons: Record<FieldKind, LucideIcon> = {
    TEXT: Type,
    LONG_TEXT: TextAlignStart,
    DATE: Calendar,
    PERIOD: CalendarRange,
    NUMBER: Hash,
    MONEY: Banknote,
    CHOICE: List,
    TABLE: Table,
};
