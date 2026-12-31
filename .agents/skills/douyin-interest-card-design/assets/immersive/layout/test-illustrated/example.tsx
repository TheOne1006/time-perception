import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Choice = { id: string; label: string };
type Props = {
  question: string; image?: string; options: Choice[]; progress?: string;
  selectedId?: string; correctId?: string; analysis?: string;
  onSelect: (id: string) => void; onNext?: () => void;
};

export default function TextQuiz(p: Props) {
  const chosen = p.options.find(o => o.id === p.selectedId);
  const answer = p.options.find(o => o.id === p.correctId);
  return <View className="quiz">
    {p.progress && <Text className="quiz-note">{p.progress}</Text>}
    <Text className="quiz-question">{p.question}</Text>
    {p.image && <Image className="quiz-picture" src={p.image} mode="aspectFit" />}
    {chosen ? <View className="quiz-answer">
      <Text className="quiz-copy">你选择了{chosen.label}</Text>
      {answer && <Text className="quiz-copy">{chosen.id === answer.id ? '回答正确' : '正确答案 · ' + answer.label}</Text>}
      {p.analysis && <Text className="quiz-note">{p.analysis}</Text>}
      {p.onNext && <View className="quiz-choice" onClick={p.onNext}><Text className="quiz-label">下一题</Text></View>}
    </View> : p.options.map(o => <View className="quiz-choice" key={o.id} onClick={() => p.onSelect(o.id)}>
      <Text className="quiz-label">{o.label}</Text>
    </View>)}
  </View>;
}
