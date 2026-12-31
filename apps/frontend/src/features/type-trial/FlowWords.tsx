import { ActTile } from "../sketch/palette";
import {
    branchText,
    nodeWho,
    whenText,
    type FlowNode,
} from "../sketch/flow";
import type { SheetField } from "../sketch/sheet";

/** Sơ đồ kể bằng lời, dùng ở chỗ hẹp. */
export function FlowWords({
    flow,
    fields,
}: {
    flow: FlowNode[];
    fields: SheetField[];
}) {
    return (
        <ol className="grid gap-2">
            {flow.map((node) =>
                node.act === "fork" ? (
                    <li key={node.id} className="flex gap-2">
                        <ActTile act="fork" />
                        <ul className="grid gap-1">
                            {node.branches.map((branch) => (
                                <li key={branch.id}>
                                    <span className="text-ink-secondary">
                                        {branch.by === "rest"
                                            ? "Còn lại"
                                            : branchText(branch, fields) ||
                                              "Chưa có điều kiện"}
                                        :
                                    </span>{" "}
                                    {branch.steps.length
                                        ? `thêm ${branch.steps.map(nodeWho).join(", rồi ")}`
                                        : "không thêm ai"}
                                </li>
                            ))}
                        </ul>
                    </li>
                ) : (
                    <li key={node.id} className="flex gap-2">
                        <ActTile act={node.act} />
                        <span>
                            <b>{nodeWho(node)}</b>
                            {node.act !== "approve" && (
                                <span className="text-ink-secondary">
                                    {" "}
                                    ·{" "}
                                    {node.act === "work"
                                        ? node.name || "xử lý sau khi duyệt"
                                        : "được báo"}
                                </span>
                            )}
                            {node.when && (
                                <span className="text-ink-secondary">
                                    {" "}
                                    · {whenText(node.when, fields)}
                                </span>
                            )}
                        </span>
                    </li>
                ),
            )}
        </ol>
    );
}
