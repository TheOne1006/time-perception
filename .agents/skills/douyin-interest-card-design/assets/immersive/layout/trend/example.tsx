import { View, Text } from '@tarojs/components';
import './example.css';

type Props = {
  title?: string; value: string; unit?: string; delta?: string; analysis: string;
  signals?: string[]; actionLabel?: string; onAction?: () => void;
};

export default function Trend(p: Props) {
  return <View className="trend">
    {p.title && <Text className="trend-label">{p.title}</Text>}
    <View className="trend-reading">
      <Text className="trend-value">{p.value}{p.unit}</Text>
      {p.delta && <Text className="trend-label">{p.delta}</Text>}
    </View>
    <Text className="trend-analysis">{p.analysis}</Text>
    {p.signals?.map((signal, i) => <Text className="trend-label" key={i}>{signal}</Text>)}
    {p.onAction && p.actionLabel && <View className="trend-action" onClick={p.onAction}>
      <Text className="trend-verb">{p.actionLabel}</Text>
    </View>}
  </View>;
}
