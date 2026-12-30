import { Box, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  border,
  cornerRadius,
  fillMaxSize,
  openURL,
  semantics,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

const IncomeWidget = () => {
  'widget';

  return (
    <Box
      contentAlignment="center"
      modifiers={[
        fillMaxSize(),
        cornerRadius(24),
        background('#161920'),
        border(1, '#262A35'),
        openURL('zest://add-income'),
        semantics({ contentDescription: 'Add Income in Zest' }),
      ]}
    >
      <Text
        color="#34D399"
        style={{
          fontSize: 36,
          fontWeight: '600',
          textAlign: 'center',
        }}
      >
        +
      </Text>
    </Box>
  );
};

export default createWidget('IncomeWidget', IncomeWidget);
