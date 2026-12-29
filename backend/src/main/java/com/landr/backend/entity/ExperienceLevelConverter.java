package com.landr.backend.entity;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter(autoApply = true)
public class ExperienceLevelConverter implements AttributeConverter<ExperienceLevel, String> {
    @Override
    public String convertToDatabaseColumn(ExperienceLevel attribute) {
        return attribute == null ? null : attribute.getValue();
    }

    @Override
    public ExperienceLevel convertToEntityAttribute(String dbData) {
        return dbData == null ? null : ExperienceLevel.fromValue(dbData);
    }
}
