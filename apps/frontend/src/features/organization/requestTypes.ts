import { useResource } from "../session/session";
import { requestTypes as builtIn } from "./copy";

type Listed = {
    code: string;
    name: string;
    /** Nhóm nghiệp vụ mà Workspace xếp loại đơn này vào. */
    category?: string | null;
    description?: string | null;
    available: boolean;
};

/** Tên loại đơn, gồm loại có sẵn và loại Workspace tự cấu hình. */
export function useRequestTypes(workspaceId: string) {
    const list = useResource<Listed[]>(
        `/api/workspaces/${workspaceId}/request-types`,
    );
    const name = (code: string) =>
        code === "LEAVE"
            ? builtIn.LEAVE
            : list.data?.find((type) => type.code === code)?.name;
    return {
        name,
        /** Tiêu đề của một đơn, ví dụ "Đơn nghỉ phép #12". */
        title: (code: string, number: number) =>
            code === "LEAVE"
                ? `Đơn nghỉ phép #${number}`
                : `${name(code) ?? "Đơn"} #${number}`,
        /** Các loại tự cấu hình đang nhận đơn mới. Chưa có khi đang tải. */
        available: list.data?.filter((type) => type.available),
        error: list.error,
        reload: list.reload,
    };
}
