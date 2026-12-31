import { View, Text, Image } from '@tarojs/components';
import './example.css';

type Props = { label: string; icon?: string; onOpen?: () => void };

export default function Tag({ label, icon, onOpen }: Props) {
  return <View className={onOpen ? 'badge badge-action' : 'badge'} onClick={onOpen}>
    {icon && <Image className="badge-icon" mode="aspectFit" src={icon} />}
    <Text className="badge-text">{label}{onOpen ? ' ›' : ''}</Text>
  </View>;
}
