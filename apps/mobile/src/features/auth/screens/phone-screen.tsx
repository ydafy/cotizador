import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, type HostInstance } from 'react-native';

import { useEnv } from '@/shared/env-context';
import { parsePhone } from '@/shared/phone';
import { createSubmitGuard } from '@/shared/submit-guard';
import { useSupabase } from '@/shared/supabase/supabase-context';
import { Box, Text, useAppTheme } from '@/shared/theme/theme';
import { Button } from '@/shared/ui/button';
import { fitHeight } from '@/shared/ui/illustrations/line-art';
import {
  PlantIllustration,
  plantHeightAt,
} from '@/shared/ui/illustrations/plant-illustration';
import { TextField } from '@/shared/ui/text-field';

import { AuthLayout } from '../components/auth-layout';
import { sendFirstCode } from '@cotizador/auth/auth-api';
import { reportAuthFailure } from '../lib/report-auth-failure';
import { initialChannel, type SendChannel } from '@cotizador/auth/send-channel';

/** Below this height the plant no longer reads, so it hides. */
const PLANT_MIN_HEIGHT = 64;

/** Where the top edge of the keyboard is on screen, or null while it is closed. */
function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(() =>
    Keyboard.isVisible() ? (Keyboard.metrics()?.screenY ?? null) : null,
  );
  useEffect(() => {
    // iOS tells before the keyboard moves, so the drawing shrinks with it.
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(
      ios ? 'keyboardWillShow' : 'keyboardDidShow',
      (event) => {
        setTop(event.endCoordinates.screenY);
      },
    );
    const hide = Keyboard.addListener(
      ios ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setTop(null);
      },
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return top;
}

/**
 * Where `view` starts on the screen, the frame of the keyboard's top, and how
 * wide it is. On edge-to-edge Android the window starts below the status bar,
 * so the view is measured on the page, which starts at the top of the screen.
 * On iOS the window is the screen.
 */
function measureOnScreen(
  view: HostInstance,
  done: (top: number, width: number) => void,
) {
  if (Platform.OS === 'android') {
    view.measure((_x, _y, width, _height, _pageX, pageY) => {
      done(pageY, width);
    });
    return;
  }
  view.measureInWindow((_x, y, width) => {
    done(y, width);
  });
}

/**
 * Sign-in, step 1: the phone number. The code goes by WhatsApp first (S2).
 * The plant drawing above the field shrinks, or hides, to keep the field and
 * "Enviar código" above the keyboard (T5).
 */
export function PhoneScreen({
  onCodeSent,
}: {
  onCodeSent: (phone: string, channel: SendChannel) => void;
}) {
  const { t } = useTranslation();
  const client = useSupabase();
  const { appEnv } = useEnv();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // The button and Enter can fire together: one send at a time.
  const [guard] = useState(createSubmitGuard);

  const send = async () => {
    const phone = parsePhone(value);
    if (!phone.ok) {
      setError(t('auth.phone.invalid'));
      return;
    }
    setError(null);
    setSending(true);
    const result = await sendFirstCode(
      client,
      phone.e164,
      initialChannel(appEnv),
    );
    setSending(false);
    if (result.ok) {
      reportAuthFailure(result.report);
      onCodeSent(phone.e164, result.channel);
    } else {
      reportAuthFailure(result.whatsappReport);
      reportAuthFailure(result.report);
      setError(t(`auth.errors.${result.error}`));
    }
  };
  const submit = () => guard.run(send);

  const theme = useAppTheme();
  const keyboardTop = useKeyboardTop();
  const slotRef = useRef<HostInstance>(null);
  // Where the drawing starts on screen and how wide it can be.
  const [slot, setSlot] = useState({ top: 0, width: 0 });
  const [formHeight, setFormHeight] = useState(0);
  const spare =
    keyboardTop === null
      ? Infinity
      : keyboardTop - theme.spacing.l - slot.top - theme.spacing.m - formHeight;
  const plantHeight =
    slot.width > 0
      ? fitHeight({
          natural: plantHeightAt(slot.width),
          spare,
          min: PLANT_MIN_HEIGHT,
        })
      : 0;

  return (
    <AuthLayout title={t('auth.phone.title')} message={t('auth.phone.message')}>
      <Box
        ref={slotRef}
        gap="m"
        onLayout={() => {
          if (!slotRef.current) {
            return;
          }
          measureOnScreen(slotRef.current, (y, width) => {
            setSlot((prev) =>
              prev.top === y && prev.width === width ? prev : { top: y, width },
            );
          });
        }}
      >
        {plantHeight > 0 ? (
          <Box alignItems="center">
            <PlantIllustration height={plantHeight} maxWidth={slot.width} />
          </Box>
        ) : null}
        <Box
          gap="m"
          onLayout={(event) => {
            setFormHeight(event.nativeEvent.layout.height);
          }}
        >
          <TextField
            label={t('auth.phone.label')}
            testID="phone-input"
            value={value}
            onChangeText={(text) => {
              // An error was about the number before this edit.
              setValue(text);
              setError(null);
            }}
            error={error}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            returnKeyType="send"
            onSubmitEditing={() => {
              void submit();
            }}
            editable={!sending}
            autoFocus
          />
          <Text variant="caption">{t('auth.phone.hint')}</Text>
          <Button
            label={sending ? t('auth.phone.sending') : t('auth.phone.submit')}
            testID="phone-submit"
            disabled={sending}
            onPress={() => {
              void submit();
            }}
          />
        </Box>
      </Box>
    </AuthLayout>
  );
}
