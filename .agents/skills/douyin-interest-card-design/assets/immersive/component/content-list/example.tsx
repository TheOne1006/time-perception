import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Content = { id: string; title: string; image?: string; summary?: string; author?: string; };
type Props = { items: Content[]; onSelect?: (id: string) => void; selectedId?: string };

export default function ContentList({ items, onSelect, selectedId }: Props) {
  return <View className="content-list">
    {items.map(item => {
      const detail = [item.author, item.summary].filter(Boolean).join(' · ');
      return <View key={item.id} className="content-row" onClick={onSelect ? () => onSelect(item.id) : undefined}>
        {item.image && <Image className="content-photo" src={item.image} mode="aspectFill" />}
        <View className="content-info">
          <Text className="content-title">{selectedId === item.id ? '已选 · ' : ''}{item.title}</Text>
          {detail && <Text className="content-note">{detail}</Text>}
        </View>
        {onSelect && <Text className="content-cue">{selectedId === item.id ? '✓' : '选择'}</Text>}
      </View>;
    })}
  </View>;
}
