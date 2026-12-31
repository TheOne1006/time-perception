import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Step = { id: string; title: string; time?: string; details?: string; image?: string };
type Props = { steps: Step[]; current?: string };

export default function Timeline({ steps, current }: Props) {
  return <View className="steps">
    {steps.map(step => <View className="step" key={step.id}>
      {step.image && <Image className="step-image" src={step.image} mode="aspectFit" />}
      <View className="step-copy">
        <Text className="step-title">{current === step.id ? '当前 · ' : ''}{step.title}</Text>
        {step.time && <Text className="step-note">{step.time}</Text>}
        {step.details && <Text className="step-note">{step.details}</Text>}
      </View>
    </View>)}
  </View>;
}
