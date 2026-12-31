import { createContext, useContext } from "react";
import type { Typed } from "../requests/forms";
import type { Request } from "./data";
import type { Delegation } from "./delegations";
import { me, signatures } from "./people";

export const root = "/dev/ui/phac-thao";
export type Amount = "normal" | "empty" | "many";
/** Đơn đang điền dở, chỉ người điền thấy. */
export type Unsent = {
    id: number;
    typeId: string;
    /** Người đề nghị, khác tôi khi nộp hộ. */
    by: string;
    saved: string;
    typed: Typed;
    /** Người đang điền. Trống là Trần Minh Phong. */
    owner?: string;
};
const nothing = () => undefined;
export const SketchContext = createContext<{
    amount: Amount;
    /** Người đang xem. Trang Trọn luồng đổi vai qua từng người. */
    viewer: string;
    clock: string;
    /** Đang thử trọn luồng, nên không dẫn sang trang khác giữa chừng. */
    trip?: boolean;
    /** Mọi thao tác lưu, duyệt, xóa chỉ hiện thông báo. */
    unsaved: (what?: string) => void;
    /** Vừa sửa thẳng vào người, phòng ban, loại đơn hoặc danh mục: vẽ lại mọi trang. */
    touch: (what?: string) => void;
    /** Giờ đã nhắc trong hôm nay, theo số đơn. */
    nudged: Record<number, string>;
    nudge: (nos: number[]) => void;
    /** Đơn tôi vừa gửi, gồm cả đơn sửa rồi gửi lại. */
    sent: Request[];
    submit: (request: Request) => void;
    /** Thay đổi trên đơn có sẵn, theo số đơn. */
    patches: Record<number, Partial<Request>>;
    patch: (no: number, change: Partial<Request>, what?: string) => void;
    drafts: Unsent[];
    saveDraft: (draft: Unsent) => void;
    dropDraft: (id: number) => void;
    /** Khóa các thông báo và đơn được báo tin mà người đang dùng đã xem. */
    seen: string[];
    see: (keys: string[]) => void;
    /** Loại thông báo để biết mà người đang dùng đã tắt. */
    muted: string[];
    mute: (kind: string, off: boolean) => void;
    delegations: Delegation[];
    delegate: (one: Delegation) => void;
    stopDelegation: (id: number) => void;
    /** Quản trị dừng hoặc đổi người nhận của vài lần nhờ duyệt thay. */
    changeDelegations: (ids: number[], change: Partial<Delegation>) => void;
    /** Hình chữ ký theo mã người: nét vẽ SVG hoặc ảnh dạng data URL. */
    signatures: Record<string, string>;
    /** Trống là xóa. Chỉ đổi chữ ký của chính người đang dùng. */
    signAs: (image?: string) => void;
}>({
    amount: "normal",
    viewer: me,
    clock: "08:30 28/12",
    unsaved: nothing,
    touch: nothing,
    nudged: {},
    nudge: nothing,

    sent: [],
    submit: nothing,
    patches: {},
    patch: nothing,
    drafts: [],
    saveDraft: nothing,
    dropDraft: nothing,
    seen: [],
    see: nothing,
    muted: [],
    mute: nothing,
    delegations: [],
    delegate: nothing,
    stopDelegation: nothing,
    changeDelegations: nothing,
    signatures,
    signAs: nothing,
});
export const useSketch = () => useContext(SketchContext);
