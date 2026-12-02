import { useIsTablet } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { useBoardStore } from '@/store/board';
import { Text, View } from '@/tw';
import { SymbolView } from '@/components/ui/SymbolView';
import { useVerticalBarEdge } from 'expo-vertical-bar';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// UIKit's leading/trailing margin inside the navigation bar.
const NAV_BAR_MARGIN = 16;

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
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // UIKit centres a custom title view when nothing else shares the bar. Normally the header
  // actions sit beside it, but with a vertical bar (iPhone Duo) they move there and the title
  // would float to the middle — so it's stretched across the bar, which keeps its content leading.
  // (`navigationItem.titleAlignment` would say this directly, but react-native-screens doesn't
  // expose it.)
  const hasVerticalBar = useVerticalBarEdge() != null;
  const fillWidth =
    hasVerticalBar && !isTablet
      ? windowWidth - insets.left - insets.right - NAV_BAR_MARGIN * 2
      : undefined;

  return (
    <View
      className={isTablet ? "items-center" : "items-left"}
      style={fillWidth ? { width: fillWidth } : undefined}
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
