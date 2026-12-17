"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "cn";
import { monthLabel, monthShortLabel } from "@/lib/period";
import {
  DIMENSIONS,
  overallScore,
  round2,
  type ReviewRecord,
} from "@/lib/types";

/**
 * Recharts needs concrete SVG paint values, so these mirror the Editorial
 * Ledger tokens in app/globals.css (chart-1 teal, chart-2 indigo, chart-3
 * ochre, ink, hairline).
 */
const SERIES_COLORS = ["#0f766e", "#4338ca", "#b45309"] as const;
const INK = "#1a1714";
const MUTED = "#6b645c";
const HAIRLINE = "#e7e2da";
const CARD = "#ffffff";

interface ChartPoint {
  month: string;
  fullMonth: string;
  outputQuality: number;
  attendance: number;
  teamwork: number;
  overall: number;
}

export interface EmployeeScoreChartProps {
  /** Reviews, oldest first. */
  reviews: ReviewRecord[];
  className?: string;
}

/** Monthly dimension scores plus a dashed overall line. */
export function EmployeeScoreChart({
  reviews,
  className,
}: EmployeeScoreChartProps) {
  const data: ChartPoint[] = reviews.map((review) => ({
    month: monthShortLabel(review.period),
    fullMonth: monthLabel(review.period),
    outputQuality: review.outputQuality,
    attendance: review.attendance,
    teamwork: review.teamwork,
    overall: round2(overallScore(review)),
  }));

  return (
    <div
      role="group"
      aria-label="Score trend across check-ins"
      className={cn("w-full", className)}
    >
      <div className="h-64 w-full sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ top: 8, right: 12, bottom: 0, left: -20 }}
          >
            <CartesianGrid
              vertical={false}
              stroke={HAIRLINE}
              strokeDasharray="2 4"
            />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={{ stroke: HAIRLINE }}
              tick={{ fill: MUTED, fontSize: 11 }}
              minTickGap={16}
              dy={6}
            />
            <YAxis
              domain={[1, 5]}
              ticks={[1, 2, 3, 4, 5]}
              width={36}
              tickLine={false}
              axisLine={false}
              tick={{ fill: MUTED, fontSize: 11 }}
            />
            <Tooltip
              cursor={{ stroke: HAIRLINE }}
              contentStyle={{
                background: CARD,
                border: `1px solid ${HAIRLINE}`,
                borderRadius: 4,
                boxShadow: "none",
                fontSize: 12,
                padding: "8px 10px",
              }}
              labelStyle={{ color: INK, fontWeight: 500, marginBottom: 4 }}
              itemStyle={{ padding: "1px 0" }}
              labelFormatter={(label, payload) =>
                payload?.[0]?.payload?.fullMonth ?? String(label)
              }
            />
            {DIMENSIONS.map((dimension, index) => {
              const color = SERIES_COLORS[index % SERIES_COLORS.length];
              return (
                <Line
                  key={dimension.key}
                  type="monotone"
                  dataKey={dimension.key}
                  name={dimension.label}
                  stroke={color}
                  strokeWidth={1.75}
                  dot={{ r: 2.5, strokeWidth: 0, fill: color }}
                  activeDot={{ r: 4 }}
                />
              );
            })}
            <Line
              type="monotone"
              dataKey="overall"
              name="Overall"
              stroke={INK}
              strokeWidth={1.25}
              strokeDasharray="4 3"
              dot={false}
              activeDot={{ r: 3.5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {DIMENSIONS.map((dimension, index) => (
          <li key={dimension.key} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-0.5 w-4 rounded-full"
              style={{
                backgroundColor: SERIES_COLORS[index % SERIES_COLORS.length],
              }}
            />
            {dimension.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="w-4 border-t border-dashed border-foreground"
          />
          Overall
        </li>
      </ul>
    </div>
  );
}
