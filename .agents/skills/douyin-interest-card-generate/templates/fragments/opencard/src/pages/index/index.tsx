import { useState } from "react";
import { View, Text } from "@tarojs/components";
import { useInitialCardData } from "../../hooks/useInitialCardData";
import "./index.css";

export default function IndexPage() {
  const { cardData, isLoading } = useInitialCardData();
  const [isSelected, setIsSelected] = useState(false);
  const initialView = cardData?.views?.initial;

  return (
    <View className="widget-root">
      <View
        className="widget-body widget-adaptive"
        __lynx_timing_flag="__lynx_timing_actual_fmp"
        onClick={() => {
          if (cardData) setIsSelected((selected) => !selected);
        }}
      >
        <Text className="widget-state-message">
          {cardData
            ? isSelected
              ? "已选择，可继续查看"
              : initialView?.highlight ?? "从这里开始补充卡片的核心内容。"
            : isLoading ? "正在加载卡片内容～" : "暂无卡片内容"}
        </Text>
      </View>
    </View>
  );
}
