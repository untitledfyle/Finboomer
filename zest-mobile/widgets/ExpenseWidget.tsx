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

const ExpenseWidget = () => {
  'widget';

  return (
    <Box
      contentAlignment="center"
      modifiers={[
        fillMaxSize(),
        cornerRadius(24),
        background('#161920'),
        border(1, '#262A35'),
        openURL('zest://add-expense'),
        semantics({ contentDescription: 'Add Expense in Zest' }),
      ]}
    >
      <Text
        color="#FB7185"
        style={{
          fontSize: 36,
          fontWeight: '600',
          textAlign: 'center',
        }}
      >
        -
      </Text>
    </Box>
  );
};

export default createWidget('ExpenseWidget', ExpenseWidget);
