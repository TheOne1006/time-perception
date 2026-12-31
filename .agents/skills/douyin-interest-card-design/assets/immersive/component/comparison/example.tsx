import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Party = { name: string; image: string };
type Props = { left: Party; right: Party; divider?: string; meta?: string };

function PartyView({ party }: { party: Party }) {
  return <View className="pair-side">
    <Image className="pair-face" src={party.image} mode="aspectFit" />
    <Text className="pair-name">{party.name}</Text>
  </View>;
}

export default function Comparison({ left, right, divider = 'VS', meta }: Props) {
  return <View className="pair">
    <View className="pair-row">
      <PartyView party={left} />
      <Text className="pair-name">{divider}</Text>
      <PartyView party={right} />
    </View>
    {meta && <Text className="pair-note">{meta}</Text>}
  </View>;
}
