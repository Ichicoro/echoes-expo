import { useTheme } from "@/hooks/use-theme";
import { SymbolView } from "expo-symbols";
import { HeaderButton } from "./HeaderButton";

export const HeaderCloseButton = ({ onPress }: { onPress: () => void }) => {
  const theme = useTheme();

  return <HeaderButton onPress={onPress}>
      <SymbolView name={"xmark"} size={18} weight={"medium"} tintColor={theme.text} />
    </HeaderButton>
}