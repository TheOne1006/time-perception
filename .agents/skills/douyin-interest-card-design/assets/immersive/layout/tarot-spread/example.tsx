import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Card = {
  id: string; position: string; frontImage: string; keyword: string; reading: string; reversed?: boolean;
};
type Props = {
  cards: Card[]; back: string; revealed: string[]; current?: string; overall?: string;
  onOpen: (id: string) => void; onReset: () => void;
};

export default function Spread(p: Props) {
  const active = p.cards.find(card => card.id === p.current && p.revealed.includes(card.id));
  const complete = p.cards.length > 0 && p.cards.every(card => p.revealed.includes(card.id));
  return <View className="spread">
    <View className="spread-cards">
      {p.cards.map(card => {
        const open = p.revealed.includes(card.id);
        return <View key={card.id} className="spread-card" onClick={() => p.onOpen(card.id)}>
          <Image src={open ? card.frontImage : p.back} mode="aspectFit"
            className={open && card.reversed ? 'spread-image spread-reversed' : 'spread-image'} />
          <Text className="spread-caption">{card.position}</Text>
        </View>;
      })}
    </View>
    {active && <Text className="spread-detail">{active.keyword} · {active.reading}</Text>}
    {complete && p.overall && <Text className="spread-detail">{p.overall}</Text>}
    {p.revealed.length > 0 && <View className="spread-reset" onClick={p.onReset}>
      <Text className="spread-caption">重新抽牌</Text>
    </View>}
  </View>;
}
