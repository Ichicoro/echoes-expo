import { Text, View } from '@/tw';
import { Pie, PolarChart, type PieSliceData } from 'victory-native';
import { Path, Skia } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

export interface DoughnutSlice {
  key: string;
  label: string;
  value: number;
  color: string;
}

interface DoughnutChartProps {
  slices: DoughnutSlice[];
  size?: number;
  centerLabel?: string;
  centerSubLabel?: string;
  selectedLabel?: string | null;
  onSlicePress?: (label: string) => void;
}

const GAP_WIDTH = 5;
const CORNER_RADIUS = 3;
const DIMMED_OPACITY = 0.3;

function polarPoint(center: { x: number; y: number }, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: center.x + r * Math.cos(rad), y: center.y + r * Math.sin(rad) };
}

function pointTowards(from: { x: number; y: number }, to: { x: number; y: number }, distance: number) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: from.x + (dx / len) * distance, y: from.y + (dy / len) * distance };
}

function RoundedSlice({ slice, dimmed }: { slice: PieSliceData; dimmed: boolean }) {
  const { center, radius: R, innerRadius: r, startAngle, endAngle, sliceIsEntireCircle } = slice;

  // The gap is a fixed pixel width, so each edge is inset by the angle that
  // subtends half that width at its own radius — a single angular inset would
  // render visibly narrower on the inner arc than on the outer one.
  const insetFor = (radius: number) => ((GAP_WIDTH / 2 / radius) * 180) / Math.PI;
  const clampInset = (deg: number) => Math.min(deg, (endAngle - startAngle) * 0.4);
  const outerInset = sliceIsEntireCircle ? 0 : clampInset(insetFor(R));
  const innerInset = sliceIsEntireCircle ? 0 : clampInset(insetFor(r));

  const a0o = startAngle + outerInset;
  const a1o = endAngle - outerInset;
  const a0i = startAngle + innerInset;
  const a1i = endAngle - innerInset;
  const outerSweep = a1o - a0o;
  const innerSweep = a1i - a0i;

  const outerStart = polarPoint(center, R, a0o);
  const outerEnd = polarPoint(center, R, a1o);
  const innerEnd = polarPoint(center, r, a1i);
  const innerStart = polarPoint(center, r, a0i);

  const path = Skia.Path.Make();

  // Clamp the fillet radius so it never exceeds the ring thickness or either arc's length.
  const cr = Math.max(
    0,
    Math.min(
      CORNER_RADIUS,
      (R - r) / 2,
      (R * ((outerSweep * Math.PI) / 180)) / 2,
      (r * ((innerSweep * Math.PI) / 180)) / 2,
    ),
  );

  if (cr < 0.5 || sliceIsEntireCircle) {
    path.moveTo(innerStart.x, innerStart.y);
    path.lineTo(outerStart.x, outerStart.y);
    path.arcToOval(Skia.XYWHRect(center.x - R, center.y - R, R * 2, R * 2), a0o, outerSweep, false);
    path.lineTo(innerEnd.x, innerEnd.y);
    path.arcToOval(Skia.XYWHRect(center.x - r, center.y - r, r * 2, r * 2), a1i, -innerSweep, false);
    path.close();
  } else {
    const outerApproach = Math.min(2, outerSweep / 8);
    const innerApproach = Math.min(2, innerSweep / 8);
    const outerStartApproach = polarPoint(center, R, a0o + outerApproach);
    const innerEndApproach = polarPoint(center, r, a1i - innerApproach);
    const startEdgePoint = pointTowards(innerStart, outerStart, cr);

    path.moveTo(startEdgePoint.x, startEdgePoint.y);
    path.arcToTangent(outerStart.x, outerStart.y, outerStartApproach.x, outerStartApproach.y, cr);
    path.arcToOval(
      Skia.XYWHRect(center.x - R, center.y - R, R * 2, R * 2),
      a0o + outerApproach,
      outerSweep - outerApproach * 2,
      false,
    );
    path.arcToTangent(outerEnd.x, outerEnd.y, innerEnd.x, innerEnd.y, cr);
    path.arcToTangent(innerEnd.x, innerEnd.y, innerEndApproach.x, innerEndApproach.y, cr);
    path.arcToOval(
      Skia.XYWHRect(center.x - r, center.y - r, r * 2, r * 2),
      a1i - innerApproach,
      -(innerSweep - innerApproach * 2),
      false,
    );
    path.arcToTangent(innerStart.x, innerStart.y, outerStart.x, outerStart.y, cr);
    path.close();
  }

  return <Path path={path} style="fill" color={slice.color} opacity={dimmed ? DIMMED_OPACITY : 1} />;
}

const INNER_RADIUS_PERCENT = 0.65;

export function DoughnutChart({
  slices,
  size = 200,
  centerLabel,
  centerSubLabel,
  selectedLabel,
  onSlicePress,
}: DoughnutChartProps) {
  const data = slices.map((s) => ({ key: s.key, label: s.label, value: s.value, color: s.color }));

  // Mirrors victory-native's own PieChart/computePieLayout math for our fixed (non-explicit-size)
  // usage, so tap hit-testing lines up with what's drawn without reaching into chart internals.
  const layout = useMemo(() => {
    const radius = size / 2;
    return {
      center: { x: size / 2, y: (size + 10) / 2 },
      radius,
      innerRadius: radius * INNER_RADIUS_PERCENT,
    };
  }, [size]);

  const sliceAngles = useMemo(() => {
    const total = slices.reduce((sum, s) => sum + s.value, 0);
    return slices.reduce<{ label: string; startAngle: number; endAngle: number }[]>((acc, s) => {
      const startAngle = acc.length > 0 ? acc[acc.length - 1].endAngle : 0;
      const sweep = total > 0 ? (s.value / total) * 360 : 0;
      acc.push({ label: s.label, startAngle, endAngle: startAngle + sweep });
      return acc;
    }, []);
  }, [slices]);

  const tapGesture = useMemo(
    () =>
      Gesture.Tap()
        .runOnJS(true)
        .onEnd((e) => {
          if (!onSlicePress) return;

          const dx = e.x - layout.center.x;
          const dy = e.y - layout.center.y;
          const dist = Math.hypot(dx, dy);
          if (dist < layout.innerRadius || dist > layout.radius) return;

          let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          angle = ((angle % 360) + 360) % 360;

          const hit = sliceAngles.find((s) => angle >= s.startAngle && angle < s.endAngle);
          if (hit) onSlicePress(hit.label);
        }),
    [layout, sliceAngles, onSlicePress],
  );

  return (
    <GestureDetector gesture={tapGesture}>
      <View style={{ width: size, height: size + 10 }}>
        <PolarChart data={data} valueKey="value" labelKey="label" colorKey="color">
          <Pie.Chart innerRadius="65%">
            {({ slice }) => (
              <RoundedSlice slice={slice} dimmed={selectedLabel != null && selectedLabel !== slice.label} />
            )}
          </Pie.Chart>
        </PolarChart>
        {(centerLabel || centerSubLabel) && (
          <View
            pointerEvents="none"
            className="absolute inset-0 items-center justify-center"
          >
            {centerLabel && (
              <Text className="text-foreground text-xl font-basteleur-bold">{centerLabel}</Text>
            )}
            {centerSubLabel && (
              <Text className="text-foreground-secondary text-xs mt-1">{centerSubLabel}</Text>
            )}
          </View>
        )}
      </View>
    </GestureDetector>
  );
}
