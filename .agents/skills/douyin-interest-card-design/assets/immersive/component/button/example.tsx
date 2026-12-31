import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Props = {
  label: string; onPress: () => void; disabled?: boolean; pending?: boolean;
  secondary?: boolean; icon?: string;
};

export default function Action({ label, onPress, disabled, pending, secondary, icon }: Props) {
  const blocked = disabled || pending;
  return <View className={`act${secondary ? " act-soft" : ""}${blocked ? " act-blocked" : ""}`}
    onClick={blocked ? undefined : onPress}>
    {icon && !pending && <Image className="act-icon" mode="aspectFit" src={icon} />}
    <Text className={secondary ? 'act-soft-label' : 'act-label'}>{pending ? '处理中…' : label}</Text>
  </View>;
}
