import { View, Text } from '@tarojs/components';
import './example.css';

type Tab = { id: string; label: string; count?: number };
type Props = { items: Tab[]; current: string; onChange: (id: string) => void };

// 仅切换同一内容区，不接管宿主导航或滑动。
export default function Tabs({ items, current, onChange }: Props) {
  return <View className="filters">
    {items.map(item => <View key={item.id} className="filter"
      onClick={current === item.id ? undefined : () => onChange(item.id)}>
      <Text className={current === item.id ? 'filter-active' : 'filter-name'}>
        {item.label}{item.count !== undefined ? ' ' + item.count : ''}
      </Text>
    </View>)}
  </View>;
}
