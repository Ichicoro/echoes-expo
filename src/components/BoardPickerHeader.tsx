import { useIsTablet } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { useBoardStore } from '@/store/board';
import { Text, View } from '@/tw';
import { SymbolView } from '@/components/ui/SymbolView';

interface BoardPickerHeaderProps {
  title: string;
}

// The actual <BoardPicker> sheet is rendered from the screen body (see
// (main)/index.tsx and (main)/(statistics)/index.tsx), not here —
// see useBoardPickerStore for why.
export function BoardPickerHeader({ title }: BoardPickerHeaderProps) {
  const theme = useTheme();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const isTablet = useIsTablet();

  return (
    <View
      className={isTablet ? "items-center" : "items-left"}
    >
      <Text className="text-xl font-semibold text-foreground font-basteleur-bold">{title}</Text>
      {currentBoard && (
        <View className="flex-row items-center gap-1">
          <Text className="text-sm" style={{ color: theme.textSecondary }}>{currentBoard.name}</Text>
          <SymbolView name={{
            ios: "rectangle.3.offgrid.fill",
            android: require("@/assets/dashboard_2_gear_rounded_fill.xml"),
          }} size={9} tintColor={`${theme.text}ff`} style={{ width: 0 }} />
        </View>
      )}
    </View>
  );
}
