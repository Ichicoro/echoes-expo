import { SymbolView } from '@/components/ui/SymbolView';
import { useTheme } from '@/hooks/use-theme';
import { Pressable, Text } from '@/tw';
import { MenuView as NativeMenuView } from '@expo/ui/community/menu';
import { useState } from 'react';
import { Modal, Platform } from 'react-native';

type MenuViewProps = React.ComponentProps<typeof NativeMenuView>;

/**
 * SwiftUI Menu / Compose DropdownMenu on native. @expo/ui's web build renders
 * the trigger but never fires an action, so on web the actions open in a
 * centered modal card instead — same props and `onPressAction` event shape.
 */
export function MenuView(props: MenuViewProps) {
  if (Platform.OS !== 'web') return <NativeMenuView {...props} />;
  return <WebMenu {...props} />;
}

function WebMenu({
  actions,
  title,
  onPressAction,
  onOpenMenu,
  onCloseMenu,
  shouldOpenOnLongPress,
  style,
  children,
}: MenuViewProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);

  const show = () => {
    setOpen(true);
    onOpenMenu?.();
  };
  const hide = () => {
    setOpen(false);
    onCloseMenu?.();
  };

  // Submenus are flattened one level deep — nothing in the app nests further.
  const items = actions.flatMap((a) => (a.subactions?.length ? a.subactions : [a]));

  return (
    <>
      <Pressable
        onPress={shouldOpenOnLongPress ? undefined : show}
        onLongPress={shouldOpenOnLongPress ? show : undefined}
        style={style}
      >
        {children}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={hide}>
        <Pressable
          onPress={hide}
          className="flex-1 items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(0,0,0,0.4)' }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            className="w-full max-w-[320px] rounded-[20px] overflow-hidden bg-background-element py-2"
          >
            {title && (
              <Text className="text-foreground-secondary text-xs font-semibold uppercase tracking-wider px-4 pt-2 pb-1">
                {title}
              </Text>
            )}
            {items
              .filter((a) => !a.attributes?.hidden)
              .map((a, i) => {
                const disabled = a.attributes?.disabled;
                const destructive = a.attributes?.destructive;
                return (
                  <Pressable
                    key={a.id ?? `${i}`}
                    disabled={disabled}
                    onPress={() => {
                      hide();
                      if (a.id) onPressAction?.({ nativeEvent: { event: a.id } });
                    }}
                    accessibilityRole="menuitem"
                    accessibilityState={{ disabled, checked: a.state === 'on' }}
                    className="flex-row items-center px-4 py-3 min-h-12"
                    style={({ pressed }) => ({
                      backgroundColor: pressed ? `${theme.text}14` : 'transparent',
                      opacity: disabled ? 0.4 : 1,
                    })}
                  >
                    <Text
                      className={`flex-1 ${destructive ? 'text-red-500' : 'text-foreground'}`}
                      style={a.titleColor ? { color: a.titleColor as string } : undefined}
                    >
                      {a.title}
                    </Text>
                    {a.state === 'on' && (
                      <SymbolView name={{ ios: 'checkmark', android: 'check' }} size={18} tintColor={theme.accent} />
                    )}
                  </Pressable>
                );
              })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
