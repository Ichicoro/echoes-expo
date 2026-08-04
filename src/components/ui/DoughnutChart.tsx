import { Text, View } from '@/tw';
import { Pie, PolarChart } from 'victory-native';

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
}

export function DoughnutChart({ slices, size = 200, centerLabel, centerSubLabel }: DoughnutChartProps) {
  const data = slices.map((s) => ({ key: s.key, label: s.label, value: s.value, color: s.color }));

  return (
    <View style={{ width: size, height: size + 10 }}>
      <PolarChart data={data} valueKey="value" labelKey="label" colorKey="color">
        <Pie.Chart innerRadius="65%">
          {() => <Pie.Slice />}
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
  );
}
