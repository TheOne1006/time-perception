import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Item = { id: string; hint: string; result: string; image?: string };
type Props = {
  items: Item[]; mode: 'single' | 'combo'; selectedIds: string[];
  onSelect: (id: string) => void; onReset: () => void; onRevealAll?: () => void;
};

// 调用方在一轮中保持 id 与结果的映射稳定，只有重置才重新抽取。
export default function Reveal(p: Props) {
  const opened = p.items.filter(item => p.selectedIds.includes(item.id));
  const single = p.mode === 'single';
  const items = single && opened.length ? opened.slice(0, 1) : p.items;
  const complete = single ? opened.length > 0 : opened.length === p.items.length;
  return <View className="reveal">
    <View className="reveal-items">
      {items.map(item => {
        const visible = p.selectedIds.includes(item.id);
        return <View key={item.id} className={single && visible ? 'reveal-result' : 'reveal-item'}
          onClick={visible || complete ? undefined : () => p.onSelect(item.id)}>
          {visible && item.image && <Image className="reveal-image" mode="aspectFit" src={item.image} />}
          <Text className="reveal-copy">{visible ? item.result : item.hint}</Text>
        </View>;
      })}
    </View>
    {!single && !complete && p.onRevealAll && <View className="reveal-button" onClick={p.onRevealAll}>
      <Text className="reveal-copy">全部揭晓</Text>
    </View>}
    {opened.length > 0 && <View className="reveal-button" onClick={p.onReset}>
      <Text className="reveal-copy">重新抽取</Text>
    </View>}
  </View>;
}
