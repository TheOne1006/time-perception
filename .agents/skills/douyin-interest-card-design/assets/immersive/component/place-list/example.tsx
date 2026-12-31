import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Place = { id: string; title: string; image?: string; address: string; distance?: string; rating?: string; };
type Props = { items: Place[]; onSelect?: (id: string) => void; selectedId?: string };

export default function PlaceList({ items, onSelect, selectedId }: Props) {
  return <View className="place-list">
    {items.map(item => {
      const detail = [item.address, item.distance, item.rating].filter(Boolean).join(' · ');
      return <View key={item.id} className="place-row" onClick={onSelect ? () => onSelect(item.id) : undefined}>
        {item.image && <Image className="place-photo" src={item.image} mode="aspectFill" />}
        <View className="place-info">
          <Text className="place-title">{selectedId === item.id ? '已选 · ' : ''}{item.title}</Text>
          {detail && <Text className="place-note">{detail}</Text>}
        </View>
        {onSelect && <Text className="place-cue">{selectedId === item.id ? '✓' : '选择'}</Text>}
      </View>;
    })}
  </View>;
}
