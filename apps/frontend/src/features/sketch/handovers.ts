// Việc được bàn giao khi một người nghỉ việc hoặc đổi chức vụ, để báo cho người nhận.
export type Handover = {
    id: number;
    to: string;
    from: string;
    /** Nhận những việc gì. */
    what: string[];
    when: string;
};
export const handovers: Handover[] = [
    { id: 1, to: "phong", from: "giang", what: ["Trưởng phòng Hành chính"], when: "17:20 24/12" },
];
/** Gom việc theo từng người nhận. */
export function handOver(from: string, list: [to: string, what: string][]) {
    for (const to of new Set(list.map(([one]) => one)))
        handovers.unshift({
            id: handovers.length + 1,
            to,
            from,
            what: list.filter(([one]) => one === to).map(([, what]) => what),
            when: "08:30 28/12",
        });
}
