package com.landr.backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class QuestionDifficultyConverter implements AttributeConverter<QuestionDifficulty, String> {
    @Override
    public String convertToDatabaseColumn(QuestionDifficulty attribute) {
        return attribute == null ? null : attribute.getValue();
    }

    @Override
    public QuestionDifficulty convertToEntityAttribute(String dbData) {
        return dbData == null ? null : QuestionDifficulty.fromValue(dbData);
    }
}
