import { useSyncExternalStore } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { Button, Txt } from './components';
import { currentDialog, showDialog, subscribeDialog } from './notify';
import { useColors } from './theme';

/** The app's own dialog, so a question looks and works the same on every device. Mounted once, in the root layout. */
export function DialogHost() {
  const color = useColors();
  const open = useSyncExternalStore(subscribeDialog, currentDialog, currentDialog);
  if (!open) return null;
  const close = () => showDialog(null);
  const { action } = open;
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <Pressable accessible={false} onPress={close} style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.55)' }}>
        {/* Catches taps on the dialog itself, which would otherwise close it. */}
        <Pressable accessible={false} style={{ width: '100%', maxWidth: 420, alignSelf: 'center', borderRadius: 26, padding: 22, gap: 10, backgroundColor: color.card }}>
          <Txt variant="heading" accessibilityRole="header">{open.title}</Txt>
          <Txt variant="soft">{open.text}</Txt>
          <View style={{ gap: 10, marginTop: 10 }}>
            {action ? <Button kind={action.harmless ? 'primary' : 'danger'} label={action.label} onPress={() => { close(); action.onPress(); }} /> : null}
            <Button kind="secondary" label={action ? 'Vazgeç' : 'Tamam'} onPress={close} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
