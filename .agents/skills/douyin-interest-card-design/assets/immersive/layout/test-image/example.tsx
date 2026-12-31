import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Choice = { id: string; image: string; label: string };
type Props = {
  question: string; options: Choice[]; selectedId?: string; correctId?: string;
  onSelect: (id: string) => void; analysis?: string; onNext?: () => void;
};

export default function PictureQuiz(p: Props) {
  const answered = p.selectedId !== undefined;
  return <View className="picture-quiz">
    <Text className="picture-question">{p.question}</Text>
    <View className="picture-options">
      {p.options.map(o => {
        const mark = answered && p.correctId === o.id ? '正确 · ' : '';
        const chosen = o.id === p.selectedId;
        return <View className="picture-choice" key={o.id}
          onClick={answered ? undefined : () => p.onSelect(o.id)}>
          <Image className="picture-clue" src={o.image} mode="aspectFit" />
          <Text className="picture-label">{chosen ? '已选 · ' : ''}{mark}{o.label}</Text>
        </View>;
      })}
    </View>
    {answered && p.analysis && <Text className="picture-label">{p.analysis}</Text>}
    {answered && p.onNext && <View className="picture-next" onClick={p.onNext}><Text className="picture-label">下一题</Text></View>}
  </View>;
}
