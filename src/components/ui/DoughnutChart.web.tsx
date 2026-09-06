import { Text, View } from '@/tw';
import { useMemo } from 'react';
import { Pressable, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';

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

// Same geometry constants as the Skia version so the two render alike.
const GAP_WIDTH = 5;
const CORNER_RADIUS = 3;
const DIMMED_OPACITY = 0.3;
const INNER_RADIUS_PERCENT = 0.65;

type Point = { x: number; y: number };

function polarPoint(center: Point, r: number, deg: number): Point {
  const rad = (deg * Math.PI) / 180;
  return { x: center.x + r * Math.cos(rad), y: center.y + r * Math.sin(rad) };
}

const fmt = (n: number) => n.toFixed(3);

// SVG arc from the current point to `to` along a circle of radius `r`,
// sweeping `sweepDeg` (positive = clockwise in screen space).
function arc(r: number, sweepDeg: number, to: Point) {
  const large = Math.abs(sweepDeg) > 180 ? 1 : 0;
  const sweep = sweepDeg >= 0 ? 1 : 0;
  return `A ${fmt(r)} ${fmt(r)} 0 ${large} ${sweep} ${fmt(to.x)} ${fmt(to.y)}`;
}

/**
 * One ring segment with a fixed-pixel gap on each side and small fillets on
 * its four corners. The fillets are approximated the way Skia's arcToTangent
 * does it: pull each corner in by `cr` along both edges and bridge with a
 * quadratic curve through the corner point.
 */
function slicePath(
  center: Point,
  R: number,
  r: number,
  startAngle: number,
  endAngle: number,
  entireCircle: boolean,
): string {
  if (entireCircle) {
    const o0 = polarPoint(center, R, 0);
    const o1 = polarPoint(center, R, 180);
    const i0 = polarPoint(center, r, 0);
    const i1 = polarPoint(center, r, 180);
    return [
      `M ${fmt(o0.x)} ${fmt(o0.y)}`,
      arc(R, 180, o1),
      arc(R, 180, o0),
      `M ${fmt(i0.x)} ${fmt(i0.y)}`,
      arc(r, -180, i1),
      arc(r, -180, i0),
      'Z',
    ].join(' ');
  }

  const insetFor = (radius: number) => ((GAP_WIDTH / 2 / radius) * 180) / Math.PI;
  const clampInset = (deg: number) => Math.min(deg, (endAngle - startAngle) * 0.4);
  const outerInset = clampInset(insetFor(R));
  const innerInset = clampInset(insetFor(r));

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

  const cr = Math.max(
    0,
    Math.min(
      CORNER_RADIUS,
      (R - r) / 2,
      (R * ((outerSweep * Math.PI) / 180)) / 2,
      (r * ((innerSweep * Math.PI) / 180)) / 2,
    ),
  );

  if (cr < 0.5) {
    return [
      `M ${fmt(innerStart.x)} ${fmt(innerStart.y)}`,
      `L ${fmt(outerStart.x)} ${fmt(outerStart.y)}`,
      arc(R, outerSweep, outerEnd),
      `L ${fmt(innerEnd.x)} ${fmt(innerEnd.y)}`,
      arc(r, -innerSweep, innerStart),
      'Z',
    ].join(' ');
  }

  // Angular distance covered by `cr` of arc length at each radius.
  const crDegOuter = ((cr / R) * 180) / Math.PI;
  const crDegInner = ((cr / r) * 180) / Math.PI;

  // Points `cr` in from each corner along the radial edges and along the arcs.
  const radial = (a: number) => ({ start: polarPoint(center, r + cr, a), end: polarPoint(center, R - cr, a) });
  const startEdge = radial(a0o);
  const endEdge = radial(a1o);
  const outerA = polarPoint(center, R, a0o + crDegOuter);
  const outerB = polarPoint(center, R, a1o - crDegOuter);
  const innerA = polarPoint(center, r, a1i - crDegInner);
  const innerB = polarPoint(center, r, a0i + crDegInner);

  const q = (corner: Point, to: Point) => `Q ${fmt(corner.x)} ${fmt(corner.y)} ${fmt(to.x)} ${fmt(to.y)}`;

  return [
    `M ${fmt(startEdge.start.x)} ${fmt(startEdge.start.y)}`,
    `L ${fmt(startEdge.end.x)} ${fmt(startEdge.end.y)}`,
    q(outerStart, outerA),
    arc(R, outerSweep - crDegOuter * 2, outerB),
    q(outerEnd, endEdge.end),
    `L ${fmt(endEdge.start.x)} ${fmt(endEdge.start.y)}`,
    q(innerEnd, innerA),
    arc(r, -(innerSweep - crDegInner * 2), innerB),
    q(innerStart, startEdge.start),
    'Z',
  ].join(' ');
}

export function DoughnutChart({
  slices,
  size = 200,
  centerLabel,
  centerSubLabel,
  selectedLabel,
  onSlicePress,
}: DoughnutChartProps) {
  // Mirrors the Skia version's layout (victory-native centers the pie in a
  // size+10 tall box) so the two line up on screen.
  const layout = useMemo(() => {
    const radius = size / 2;
    return {
      center: { x: size / 2, y: (size + 10) / 2 },
      radius,
      innerRadius: radius * INNER_RADIUS_PERCENT,
    };
  }, [size]);

  const paths = useMemo(() => {
    const total = slices.reduce((sum, s) => sum + s.value, 0);
    return slices.reduce<{ key: string; label: string; color: string; startAngle: number; endAngle: number; d: string }[]>(
      (acc, s) => {
        const sweep = total > 0 ? (s.value / total) * 360 : 0;
        const startAngle = acc.length > 0 ? acc[acc.length - 1].endAngle : 0;
        const endAngle = startAngle + sweep;
        acc.push({
          key: s.key,
          label: s.label,
          color: s.color,
          startAngle,
          endAngle,
          d: slicePath(layout.center, layout.radius, layout.innerRadius, startAngle, endAngle, sweep >= 360),
        });
        return acc;
      },
      [],
    );
  }, [slices, layout]);

  // Taps are hit-tested on the container by angle, the same way the native
  // chart does it — react-native-svg's web build leaks responder props onto
  // the DOM when `onPress` is put on a <Path>.
  const handlePress = (e: GestureResponderEvent) => {
    if (!onSlicePress) return;
    const dx = e.nativeEvent.locationX - layout.center.x;
    const dy = e.nativeEvent.locationY - layout.center.y;
    const dist = Math.hypot(dx, dy);
    if (dist < layout.innerRadius || dist > layout.radius) return;
    const angle = (((Math.atan2(dy, dx) * 180) / Math.PI) % 360 + 360) % 360;
    const hit = paths.find((p) => angle >= p.startAngle && angle < p.endAngle);
    if (hit) onSlicePress(hit.label);
  };

  return (
    <Pressable onPress={handlePress} disabled={!onSlicePress} style={{ width: size, height: size + 10 }}>
      <Svg width={size} height={size + 10}>
        {paths.map((p) => (
          <Path
            key={p.key}
            d={p.d}
            fill={p.color}
            opacity={selectedLabel != null && selectedLabel !== p.label ? DIMMED_OPACITY : 1}
          />
        ))}
      </Svg>
      {(centerLabel || centerSubLabel) && (
        <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
          {centerLabel && (
            <Text className="text-foreground text-xl font-basteleur-bold">{centerLabel}</Text>
          )}
          {centerSubLabel && (
            <Text className="text-foreground-secondary text-xs mt-1">{centerSubLabel}</Text>
          )}
        </View>
      )}
    </Pressable>
  );
}
