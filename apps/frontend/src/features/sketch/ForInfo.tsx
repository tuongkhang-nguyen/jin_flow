// Đơn được báo tin: đơn báo tin cho tôi, chỉ để xem. Không có nút duyệt.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ArrowLeft, CheckCheck, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/display";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { Blank, PageTitle, RequestRow, RequestView, Split } from "./bits";
import { root, useSketch } from "./context";
import { person, type Request } from "./data";
import { clockIn, statusOf } from "./status";
import { tellKey, tellOf, useRequests } from "./store";
import { matches } from "./table";


export function ForInfo() {
    const { seen, see } = useSketch();
    const { told } = useRequests();
    const { no } = useParams();
    const navigate = useNavigate();
    const [search, setSearch] = useState("");
    const [kind, setKind] = useState("");
    const [fresh, setFresh] = useState(false);
    const isNew = (one: Request) => !seen.includes(tellKey(one));
    const opened = told.find((one) => String(one.no) === no);
    const unseen = opened && isNew(opened) ? tellKey(opened) : "";
    // Mở ra là đã xem, kể cả khi mở từ thông báo.
    useEffect(() => {
        if (unseen) see([unseen]);
    }, [unseen, see]);
    const news = told.filter(isNew);
    const found = told.filter(
        (one) =>
            // Đơn đang mở vừa thành đã xem thì chưa biến mất khỏi danh sách.
            (!fresh || isNew(one) || one === opened) &&
            (!kind || one.type === kind) &&
            matches(`#${one.no} ${one.type} ${person(one.by).name}`, search),
    );
    const kinds = [...new Set(told.map(({ type }) => type))].sort((a, b) =>
        a.localeCompare(b, "vi"),
    );
    const open = (one?: Request) =>
        void navigate(`${root}/de-biet${one ? `/${one.no}` : ""}`);
    const badge = (one: Request) => (
        <StatusBadge tone={statusOf(one).tone}>{statusOf(one).text}</StatusBadge>
    );
    return (
        <>
            <PageTitle title="Đơn được báo tin" className={opened && "hidden shell:flex"}>
                <Button
                    variant="outline"
                    size="small"
                    className="ms-auto"
                    disabled={!news.length}
                    onClick={() => see(news.map(tellKey))}
                >
                    <CheckCheck aria-hidden />
                    Đánh dấu tất cả đã xem
                </Button>
            </PageTitle>
            {!told.length ? (
                <Blank
                    icon={Eye}
                    color="teal"
                    title="Chưa có đơn nào báo cho bạn"
                    description="Đơn báo cho bạn sẽ hiện ở đây, kèm lý do vì sao bạn được báo. Bạn không phải duyệt."
                />
            ) : (
                <Split
                    opened={Boolean(opened)}
                    list={
                        <>
                            <div className="grid gap-2 border-b border-border p-2">
                                <Input
                                    type="search"
                                    aria-label="Tìm đơn"
                                    placeholder="Tìm số đơn, người gửi"
                                    className="shell:min-h-9 shell:py-1"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                />
                                <div className="flex gap-2">
                                    <Select
                                        aria-label="Lọc theo loại đơn"
                                        className="min-w-0 flex-1 shell:min-h-9 shell:py-1"
                                        value={kind}
                                        onChange={(event) => setKind(event.target.value)}
                                    >
                                        <option value="">Mọi loại đơn</option>
                                        {kinds.map((type) => (
                                            <option key={type}>{type}</option>
                                        ))}
                                    </Select>
                                    <Button
                                        variant={fresh ? "secondary" : "outline"}
                                        size="small"
                                        className="shrink-0 px-2"
                                        aria-pressed={fresh}
                                        onClick={() => setFresh(!fresh)}
                                    >
                                        Chưa xem ({news.length})
                                    </Button>
                                </div>
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto">
                                {found.map((one) => (
                                    <RequestRow
                                        key={one.no}
                                        request={one}
                                        line={`${person(one.by).name} · ${clockIn(tellOf(one)!.when)}`}
                                        tags={[tellOf(one)!.check]}
                                        badge={badge(one)}
                                        fresh={isNew(one)}
                                        open={one === opened}
                                        onOpen={() => open(one)}
                                    />
                                ))}
                                {!found.length && (
                                    <EmptyState
                                        title={
                                            fresh && !search && !kind
                                                ? "Bạn đã xem hết"
                                                : "Không có đơn nào khớp"
                                        }
                                        description="Tắt bớt bộ lọc để xem các đơn khác."
                                        action={
                                            <Button
                                                variant="outline"
                                                onClick={() => {
                                                    setSearch("");
                                                    setKind("");
                                                    setFresh(false);
                                                }}
                                            >
                                                Xóa bộ lọc
                                            </Button>
                                        }
                                    />
                                )}
                            </div>
                        </>
                    }
                    detail={
                        opened ? (
                            <RequestView
                                key={opened.no}
                                request={opened}
                                locked
                                badge={badge(opened)}
                                notice={
                                    <p className="text-sm text-ink-secondary">
                                        <b className="text-ink">
                                            {tellOf(opened)!.check ??
                                                "Báo để bạn nắm tin"}
                                            .
                                        </b>{" "}
                                        Báo lúc {clockIn(tellOf(opened)!.when)}, bạn không cần
                                        duyệt.
                                    </p>
                                }
                                onBack={() => open()}
                                actions={
                                    <Button variant="outline" onClick={() => open()}>
                                        <ArrowLeft aria-hidden />
                                        Về danh sách
                                    </Button>
                                }
                            />
                        ) : (
                            <EmptyState
                                title="Chọn một đơn để xem"
                                description={
                                    news.length
                                        ? `Bạn có ${news.length} đơn chưa xem.`
                                        : "Bạn đã xem hết các đơn ở đây."
                                }
                            />
                        )
                    }
                />
            )}
        </>
    );
}
