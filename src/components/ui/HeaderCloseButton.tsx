import { useTheme } from "@/hooks/use-theme";
import { SymbolView } from '@/components/ui/SymbolView';
import { HeaderButton } from "./HeaderButton";
import { useIsTablet } from "@/hooks/use-tablet";
import { Platform } from "react-native";

export const HeaderCloseButton = ({ onPress }: { onPress: () => void }) => {
  const theme = useTheme();

  return <HeaderButton onPress={onPress}>
      <SymbolView name={"xmark"} size={18} weight={"medium"} tintColor={theme.text} />
    </HeaderButton>
}
/**
 * Whether a screen opened with the root layout's `sheetPresentation` needs its own close button.
 * On iOS that's a sheet only on iPad; on iPhone it's a plain push, where the native back button is
 * the right control — and the one the system can move out of the bar (iPhone Duo's side bar),
 * which a custom `headerLeft` never is. Keep in sync with `sheetPresentation` in app/_layout.tsx.
 */
export function useNeedsSheetCloseButton(): boolean {
  const isTablet = useIsTablet();
  return Platform.OS !== 'ios' || isTablet;
}
