"""
AI Judge — FastAPI Backend
Database models (SQLAlchemy)
"""
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Boolean,
    DateTime, ForeignKey, Text, Enum as SAEnum, Index
)
from sqlalchemy.orm import relationship, declarative_base

Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id         = Column(Integer, primary_key=True, index=True)
    username   = Column(String(50), unique=True, index=True, nullable=False)
    email      = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    is_admin   = Column(Boolean, default=False)
    is_active  = Column(Boolean, default=True)
    expires_at = Column(DateTime, nullable=True)  # None = Vĩnh viễn (Permanent)
    created_at = Column(DateTime, default=datetime.utcnow)

    submissions = relationship("Submission", back_populates="user")


class Problem(Base):
    __tablename__ = "problems"

    id          = Column(Integer, primary_key=True, index=True)
    code        = Column(String(50), unique=True, index=True, nullable=False)  # e.g. AI-001
    name        = Column(String(255), nullable=False)
    description = Column(Text, default="")
    problem_type = Column(String(50), default="classification")  # classification/regression/nlp/cv
    metric      = Column(String(50), default="accuracy")         # accuracy/f1/rmse/mae/auc
    ac_threshold = Column(Float, default=0.70)                   # score >= this → AC
    max_submissions_per_day = Column(Integer, default=5)
    train_file  = Column(String(255), default="")  # path to train.csv
    test_file   = Column(String(255), default="")  # path to X_test.csv
    answer_file = Column(String(255), default="")  # path to y_test.csv (hidden)
    train_url   = Column(String(512), default="", nullable=True)  # External URL for train dataset (Drive, R2, HF)
    test_url    = Column(String(512), default="", nullable=True)  # External URL for test dataset
    is_external_dataset = Column(Boolean, default=False)          # True if dataset hosted externally
    public_ratio = Column(Float, default=0.30)     # 30% public, 70% private
    custom_metric_code = Column(Text, default="", nullable=True)  # Custom Python code
    higher_is_better   = Column(Boolean, default=True)            # True: higher is better, False: lower
    is_public   = Column(Boolean, default=True)                   # True: public on /problems, False: private (contest only)
    is_active   = Column(Boolean, default=True)
    created_at  = Column(DateTime, default=datetime.utcnow)

    submissions = relationship("Submission", back_populates="problem")
    contest_problems = relationship("ContestProblem", back_populates="problem")


class Submission(Base):
    __tablename__ = "submissions"
    __table_args__ = (
        Index("idx_submission_prob_user_score", "problem_id", "user_id", "public_score"),
        Index("idx_submission_user", "user_id"),
    )

    id          = Column(Integer, primary_key=True, index=True)
    user_id     = Column(Integer, ForeignKey("users.id"), nullable=False)
    problem_id  = Column(Integer, ForeignKey("problems.id"), nullable=False)
    contest_id  = Column(Integer, ForeignKey("contests.id"), nullable=True)
    file_path   = Column(String(512), default="", server_default="")     # stored submission file
    description = Column(String(255), default="", server_default="")
    # Scores
    public_score  = Column(Float, nullable=True)     # scored on 30% public
    private_score = Column(Float, nullable=True)     # scored on 70% private (revealed after contest)
    # Status: pending / scoring / ac / partial / wa / error
    status      = Column(String(20), default="pending", server_default="pending")
    error_msg   = Column(Text, default="", server_default="")
    created_at  = Column(DateTime, default=datetime.utcnow)

    user    = relationship("User", back_populates="submissions")
    problem = relationship("Problem", back_populates="submissions")
    contest = relationship("Contest", back_populates="submissions")


class Contest(Base):
    __tablename__ = "contests"

    id          = Column(Integer, primary_key=True, index=True)
    name        = Column(String(255), nullable=False)
    description = Column(Text, default="")
    start_time  = Column(DateTime, nullable=False)
    end_time    = Column(DateTime, nullable=False)
    is_public   = Column(Boolean, default=True)
    private_revealed = Column(Boolean, default=False)  # has private LB been revealed?
    created_at  = Column(DateTime, default=datetime.utcnow)

    problems    = relationship("ContestProblem", back_populates="contest")
    submissions = relationship("Submission", back_populates="contest")


class ContestProblem(Base):
    __tablename__ = "contest_problems"

    id         = Column(Integer, primary_key=True, index=True)
    contest_id = Column(Integer, ForeignKey("contests.id"), nullable=False)
    problem_id = Column(Integer, ForeignKey("problems.id"), nullable=False)
    order      = Column(Integer, default=0)

    contest = relationship("Contest", back_populates="problems")
    problem = relationship("Problem", back_populates="contest_problems")


class Blog(Base):
    __tablename__ = "blogs"

    id           = Column(Integer, primary_key=True, index=True)
    title        = Column(String(255), nullable=False)
    body         = Column(Text, nullable=False)
    author_id    = Column(Integer, ForeignKey("users.id"), nullable=False)
    contest_id   = Column(Integer, ForeignKey("contests.id"), nullable=True)
    is_sticky    = Column(Boolean, default=False)
    is_published = Column(Boolean, default=True)
    created_at   = Column(DateTime, default=datetime.utcnow)
    updated_at   = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    author  = relationship("User")
    contest = relationship("Contest")

