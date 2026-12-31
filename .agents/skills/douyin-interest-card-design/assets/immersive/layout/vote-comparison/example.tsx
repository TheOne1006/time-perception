import { View, Text } from '@tarojs/components';
import './example.css';

import Comparison from '../../component/comparison/example';
import Vote from '../../component/vote/example';

type Party = { id: string; name: string; image: string; votes?: number };
type Props = {
  prompt: string; left: Party; right: Party; meta?: string;
  selectedId?: string; pending?: boolean; onVote: (id: string) => void;
};

export default function Match(p: Props) {
  const options = [p.left, p.right].map(item => ({ ...item, label: item.name }));
  return <View className="match">
    <Text className="match-question">{p.prompt}</Text>
    <Comparison left={p.left} right={p.right} meta={p.meta} />
    <Vote options={options} selectedId={p.selectedId} pending={p.pending} onVote={p.onVote} />
  </View>;
}
