import { View, Text } from '@tarojs/components';
import './example.css';

type Option = { id: string; label: string; votes?: number };
type Props = { options: Option[]; selectedId?: string; onVote: (id: string) => void; pending?: boolean };

export default function Vote({ options, selectedId, onVote, pending }: Props) {
  const voted = selectedId !== undefined;
  const countsKnown = options.every(item => item.votes !== undefined && item.votes >= 0);
  const total = options.reduce((sum, item) => sum + (item.votes ?? 0), 0);
  return <View className="poll">
    {options.map(item => {
      const chosen = item.id === selectedId;
      const shown = voted && countsKnown;
      const ratio = total > 0 ? Math.round(100 * (item.votes ?? 0) / total) : 0;
      return <View key={item.id} className={chosen ? 'poll-row poll-chosen' : 'poll-row'}
        onClick={voted || pending ? undefined : () => onVote(item.id)}>
        <Text className={chosen ? 'poll-selected' : 'poll-label'}>
          {chosen ? '已投 · ' : ''}{item.label}{shown ? '  ' + (total ? ratio + '%' : '0 票') : ''}
        </Text>
      </View>;
    })}
    {pending && <Text className="poll-note">投票中…</Text>}
  </View>;
}
