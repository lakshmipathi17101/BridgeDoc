// face_detector.cpp
// A small, non-NDA example mimicking the kind of research C++ you'd get handed:
// a face detector using OpenCV's Haar cascades, with magic constants, no
// error messages worth printing, and zero documentation.

#include <opencv2/opencv.hpp>
#include <opencv2/objdetect.hpp>
#include <iostream>
#include <vector>
#include <string>

struct DetectedFace {
    int x, y, w, h;
    float confidence;
};

class FaceDetector {
public:
    FaceDetector(const std::string& cascade_path) {
        if (!cascade_.load(cascade_path)) {
            std::cerr << "load fail" << std::endl;
        }
        scale_ = 1.1;
        min_neighbors_ = 3;
        min_size_ = cv::Size(30, 30);
    }

    std::vector<DetectedFace> detect(const cv::Mat& frame_bgr) {
        cv::Mat gray;
        cv::cvtColor(frame_bgr, gray, cv::COLOR_BGR2GRAY);
        cv::equalizeHist(gray, gray);

        std::vector<cv::Rect> rects;
        cascade_.detectMultiScale(gray, rects, scale_, min_neighbors_, 0, min_size_);

        std::vector<DetectedFace> out;
        for (const auto& r : rects) {
            // confidence is hardcoded — research code, no real scoring
            out.push_back({ r.x, r.y, r.width, r.height, 0.85f });
        }
        return out;
    }

private:
    cv::CascadeClassifier cascade_;
    double scale_;
    int min_neighbors_;
    cv::Size min_size_;
};

int main(int argc, char** argv) {
    if (argc < 3) {
        std::cerr << "usage: face_detector <cascade.xml> <image.jpg>" << std::endl;
        return 1;
    }
    FaceDetector det(argv[1]);
    cv::Mat img = cv::imread(argv[2]);
    if (img.empty()) return 2;

    auto faces = det.detect(img);
    for (const auto& f : faces) {
        std::cout << f.x << "," << f.y << "," << f.w << "," << f.h
                  << "," << f.confidence << std::endl;
    }
    return 0;
}
