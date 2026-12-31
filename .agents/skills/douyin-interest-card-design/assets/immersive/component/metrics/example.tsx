import { View, Text } from '@tarojs/components';
import './example.css';

type Metric = { id: string; name: string; value: string; unit?: string; delta?: string };

export default function Metrics({ items }: { items: Metric[] }) {
  return <View className="metrics">
    {items.map(m => <View className="metric" key={m.id}>
      <Text className="metric-name">{m.name}</Text>
      <Text className="metric-value">{m.value}{m.unit}</Text>
      {m.delta && <Text className="metric-change">{m.delta}</Text>}
    </View>)}
  </View>;
}
