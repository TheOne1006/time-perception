import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Product = { id: string; title: string; image?: string; price: string; originalPrice?: string; note?: string; };
type Props = { items: Product[]; onSelect?: (id: string) => void; selectedId?: string };

export default function ProductList({ items, onSelect, selectedId }: Props) {
  return <View className="product-list">
    {items.map(item => {
      const detail = [item.originalPrice ? "原价 " + item.originalPrice : "", item.note].filter(Boolean).join(' · ');
      return <View key={item.id} className="product-row" onClick={onSelect ? () => onSelect(item.id) : undefined}>
        {item.image && <Image className="product-photo" src={item.image} mode="aspectFit" />}
        <View className="product-info">
          <Text className="product-title">{selectedId === item.id ? '已选 · ' : ''}{item.title}</Text>
          <Text className="product-price">{item.price}</Text>
          {detail && <Text className="product-note">{detail}</Text>}
        </View>
        {onSelect && <Text className="product-cue">{selectedId === item.id ? '✓' : '选择'}</Text>}
      </View>;
    })}
  </View>;
}
