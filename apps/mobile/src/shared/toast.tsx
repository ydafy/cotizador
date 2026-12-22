import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { toastMotion } from './motion';
import { Box, Text, useAppTheme } from './theme/theme';
import {
  hideToast,
  NO_TOAST,
  showToast,
  TOAST_DURATION_MS,
  type ShownToast,
  type ToastRequest,
  type ToastState,
} from './toast-state';
import { Icon } from './ui/icon';
import { Sillar } from './ui/sillar';
import { useReduceMotion } from './use-reduce-motion';

interface ToastValue {
  show: (request: ToastRequest) => void;
}

const ToastContext = createContext<ToastValue | null>(null);

type Action =
  { type: 'show'; request: ToastRequest } | { type: 'hide'; id: number };

const reduce = (state: ToastState, action: Action): ToastState =>
  action.type === 'show'
    ? showToast(state, action.request)
    : hideToast(state, action.id);

/**
 * Holds the app's toast (S14), at the root so a toast stays while the owner
 * moves between screens. It draws the toast over every screen.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, NO_TOAST);
  const show = useCallback((request: ToastRequest) => {
    dispatch({ type: 'show', request });
  }, []);
  const hide = useCallback((id: number) => {
    dispatch({ type: 'hide', id });
  }, []);
  const value = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext value={value}>
      <Box flex={1}>
        {children}
        <ToastHost shown={state.shown} onHide={hide} />
      </Box>
    </ToastContext>
  );
}

const ignore = () => {};

/** `show({ message, tone })` confirms what just happened in a toast (S14). */
export const useToast = (): ToastValue => use(ToastContext) ?? { show: ignore };

/**
 * The toast at the top, under the safe area: a check and the message on the
 * inverse fill. It leaves after `TOAST_DURATION_MS` or on a tap. Screen
 * readers hear it as it appears. It slides in and out unless the system asks
 * to reduce motion.
 */
function ToastHost({
  shown,
  onHide,
}: {
  shown: ShownToast | null;
  onHide: (id: number) => void;
}) {
  const { t } = useTranslation();
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const motion = toastMotion(useReduceMotion());
  // What is drawn: the toast on screen, or the one leaving.
  const [drawn, setDrawn] = useState<ShownToast | null>(null);
  const [progress] = useState(() => new Animated.Value(0));
  if (shown && shown !== drawn) {
    setDrawn(shown);
  }
  const shownId = shown?.id;
  const shownMessage = shown?.message;

  useEffect(() => {
    if (shownId === undefined || shownMessage === undefined) {
      return undefined;
    }
    AccessibilityInfo.announceForAccessibility(shownMessage);
    const timer = setTimeout(() => {
      onHide(shownId);
    }, TOAST_DURATION_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [shownId, shownMessage, onHide]);

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: shown ? 1 : 0,
      duration: motion.durationMs,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !shown) {
        setDrawn(null);
      }
    });
    return () => {
      animation.stop();
    };
  }, [shown, progress, motion.durationMs]);

  if (!drawn) {
    return null;
  }
  return (
    <Box
      position="absolute"
      left={0}
      right={0}
      top={0}
      paddingHorizontal="l"
      pointerEvents="box-none"
      style={{ paddingTop: insets.top + theme.spacing.s }}
    >
      <Animated.View
        style={{
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [motion.offset, 0],
              }),
            },
          ],
        }}
      >
        <Pressable
          onPress={() => {
            onHide(drawn.id);
          }}
          accessibilityRole="button"
          accessibilityLabel={drawn.message}
          accessibilityHint={t('toast.dismissHint')}
          testID="toast"
        >
          <Sillar
            chamfer="m"
            edge="inverse"
            fill="inverse"
            paddingHorizontal="m"
            paddingVertical="m"
            flexDirection="row"
            alignItems="center"
            gap="s"
          >
            <Icon name="check" color="onInverse" size={20} />
            <Box flex={1} minWidth={0}>
              <Text variant="body" fontWeight="700" color="onInverse">
                {drawn.message}
              </Text>
            </Box>
          </Sillar>
        </Pressable>
      </Animated.View>
    </Box>
  );
}
